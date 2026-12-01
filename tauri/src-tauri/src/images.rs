//! Turns a picked picture into a small, self-contained image the page can show.
//! The app keeps its own copy, so the tile/avatar keeps working even if the
//! original file is moved or deleted.

use base64::{engine::general_purpose::STANDARD, Engine};
use image::{imageops::FilterType, DynamicImage, GenericImageView};
use std::io::Cursor;
use std::path::Path;

const MAX_FILE_BYTES: u64 = 25 * 1024 * 1024; // refuse anything bigger than 25 MB
const SHORT_SIDE: u32 = 256; // plenty for a tile or the avatar on a Retina screen
const LONG_SIDE: u32 = 1024;

pub fn picture_to_data_url(path: &Path) -> Result<String, String> {
    let meta = std::fs::metadata(path).map_err(|_| "File not found".to_string())?;
    if !meta.is_file() || meta.len() > MAX_FILE_BYTES {
        return Err("Pick an image file smaller than 25 MB".into());
    }
    let bytes = std::fs::read(path).map_err(|e| e.to_string())?;
    let img = image::load_from_memory(&bytes).map_err(|_| "This file isn't a supported image".to_string())?;
    let img = shrink(img);

    if img.color().has_alpha() {
        Ok(format!("data:image/png;base64,{}", STANDARD.encode(encode_png(&img).ok_or("encode failed")?)))
    } else {
        let mut out = Cursor::new(Vec::new());
        image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, 88)
            .encode_image(&img.to_rgb8())
            .map_err(|e| e.to_string())?;
        Ok(format!("data:image/jpeg;base64,{}", STANDARD.encode(out.into_inner())))
    }
}

pub fn png_to_data_url(png: &[u8]) -> String {
    format!("data:image/png;base64,{}", STANDARD.encode(png))
}

pub fn encode_png(img: &DynamicImage) -> Option<Vec<u8>> {
    let mut out = Cursor::new(Vec::new());
    img.write_to(&mut out, image::ImageFormat::Png).ok()?;
    Some(out.into_inner())
}

fn shrink(img: DynamicImage) -> DynamicImage {
    let (w, h) = img.dimensions();
    let scale = (SHORT_SIDE as f32 / w.min(h) as f32)
        .min(LONG_SIDE as f32 / w.max(h) as f32)
        .min(1.0);
    if scale >= 1.0 {
        return img;
    }
    let nw = ((w as f32 * scale).round() as u32).max(1);
    let nh = ((h as f32 * scale).round() as u32).max(1);
    img.resize_exact(nw, nh, FilterType::Lanczos3)
}
