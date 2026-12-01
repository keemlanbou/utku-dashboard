//! Gets an app's real icon as PNG bytes, the native way on each OS.

use std::path::Path;

/// macOS: ask Finder's icon service (NSWorkspace) for the icon of the .app bundle.
/// This also works for apps that keep their icon in an asset catalog instead of an .icns file.
#[cfg(target_os = "macos")]
pub fn app_icon_png(path: &Path) -> Option<Vec<u8>> {
    use objc2::AnyThread;
    use objc2_app_kit::{NSBitmapImageFileType, NSBitmapImageRep, NSWorkspace};
    use objc2_foundation::{NSDictionary, NSPoint, NSRect, NSSize, NSString};

    let image = NSWorkspace::sharedWorkspace().iconForFile(&NSString::from_str(path.to_str()?));
    let mut rect = NSRect::new(NSPoint::new(0.0, 0.0), NSSize::new(256.0, 256.0));
    // Let AppKit pick the best size for a 256x256 point image.
    let cg = unsafe { image.CGImageForProposedRect_context_hints(&mut rect, None, None) }?;
    let rep = NSBitmapImageRep::initWithCGImage(NSBitmapImageRep::alloc(), &cg);
    let png = unsafe {
        rep.representationUsingType_properties(NSBitmapImageFileType::PNG, &NSDictionary::new())
    }?;
    Some(png.to_vec())
}

/// Windows: ask the Shell for the file's icon in its largest ("jumbo", 256px) form.
/// Works for .exe, .lnk (the shortcut target's icon), .bat and .cmd.
#[cfg(target_os = "windows")]
pub fn app_icon_png(path: &Path) -> Option<Vec<u8>> {
    use windows::core::{HSTRING, PCWSTR};
    use windows::Win32::Storage::FileSystem::FILE_FLAGS_AND_ATTRIBUTES;
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_APARTMENTTHREADED};
    use windows::Win32::UI::Controls::{IImageList, ILD_TRANSPARENT};
    use windows::Win32::UI::Shell::{SHGetFileInfoW, SHGetImageList, SHFILEINFOW, SHGFI_SYSICONINDEX, SHIL_JUMBO};
    use windows::Win32::UI::WindowsAndMessaging::DestroyIcon;

    unsafe {
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let wide = HSTRING::from(path.as_os_str());
        let mut info = SHFILEINFOW::default();
        let found = SHGetFileInfoW(
            PCWSTR(wide.as_ptr()),
            FILE_FLAGS_AND_ATTRIBUTES(0),
            Some(&mut info),
            std::mem::size_of::<SHFILEINFOW>() as u32,
            SHGFI_SYSICONINDEX,
        );
        if found == 0 {
            return None;
        }
        let list: IImageList = SHGetImageList(SHIL_JUMBO as i32).ok()?;
        let hicon = list.GetIcon(info.iIcon, ILD_TRANSPARENT.0).ok()?;
        let png = hicon_to_png(hicon);
        let _ = DestroyIcon(hicon);
        png
    }
}

#[cfg(target_os = "windows")]
unsafe fn hicon_to_png(hicon: windows::Win32::UI::WindowsAndMessaging::HICON) -> Option<Vec<u8>> {
    use windows::Win32::Graphics::Gdi::{
        CreateCompatibleDC, DeleteDC, DeleteObject, GetDIBits, GetObjectW, BITMAP, BITMAPINFO,
        BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HGDIOBJ,
    };
    use windows::Win32::UI::WindowsAndMessaging::{GetIconInfo, ICONINFO};

    let mut ii = ICONINFO::default();
    GetIconInfo(hicon, &mut ii).ok()?;
    let (color, mask) = (ii.hbmColor, ii.hbmMask);
    let cleanup = || {
        let _ = DeleteObject(HGDIOBJ(color.0));
        let _ = DeleteObject(HGDIOBJ(mask.0));
    };
    if color.is_invalid() {
        cleanup();
        return None;
    }

    let mut bm = BITMAP::default();
    if GetObjectW(
        HGDIOBJ(color.0),
        std::mem::size_of::<BITMAP>() as i32,
        Some(&mut bm as *mut BITMAP as *mut _),
    ) == 0
    {
        cleanup();
        return None;
    }
    let (w, h) = (bm.bmWidth, bm.bmHeight);
    if w <= 0 || h <= 0 || w > 1024 || h > 1024 {
        cleanup();
        return None;
    }

    let mut bmi = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
            biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: w,
            biHeight: -h, // top-down rows
            biPlanes: 1,
            biBitCount: 32,
            biCompression: BI_RGB.0,
            ..Default::default()
        },
        ..Default::default()
    };
    let mut buf = vec![0u8; (w * h * 4) as usize];
    let hdc = CreateCompatibleDC(None);
    let lines = GetDIBits(
        hdc,
        color,
        0,
        h as u32,
        Some(buf.as_mut_ptr() as *mut _),
        &mut bmi,
        DIB_RGB_COLORS,
    );
    let _ = DeleteDC(hdc);
    cleanup();
    if lines == 0 {
        return None;
    }

    // Windows gives BGRA; PNG wants RGBA.
    let mut any_alpha = false;
    for px in buf.chunks_exact_mut(4) {
        px.swap(0, 2);
        any_alpha |= px[3] != 0;
    }
    if !any_alpha {
        // Old-style icon without transparency: treat it as fully opaque.
        for px in buf.chunks_exact_mut(4) {
            px[3] = 255;
        }
    }
    let img = image::RgbaImage::from_raw(w as u32, h as u32, buf)?;
    crate::images::encode_png(&crop_to_content(img))
}

/// The "jumbo" list puts small (32/48px) icons in the top-left corner of a 256px canvas.
/// Crop to the visible part so those icons still fill the tile.
#[cfg(target_os = "windows")]
fn crop_to_content(img: image::RgbaImage) -> image::DynamicImage {
    let (w, h) = img.dimensions();
    let (mut max_x, mut max_y) = (0u32, 0u32);
    for (x, y, p) in img.enumerate_pixels() {
        if p[3] > 0 {
            max_x = max_x.max(x);
            max_y = max_y.max(y);
        }
    }
    let side = (max_x.max(max_y) + 1).min(w).min(h);
    let dynimg = image::DynamicImage::ImageRgba8(img);
    if side >= w || side < 8 {
        dynimg
    } else {
        dynimg.crop_imm(0, 0, side, side)
    }
}

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
pub fn app_icon_png(_path: &Path) -> Option<Vec<u8>> {
    None
}
