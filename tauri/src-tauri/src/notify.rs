//! "Time's up" notification.
//! macOS: Apple's UserNotifications (asks permission once, the first time you start the timer).
//! Windows: the notification plugin (Windows toast).

#[cfg(target_os = "macos")]
mod mac {
    use block2::RcBlock;
    use objc2::rc::Retained;
    use objc2::runtime::{Bool, NSObject, NSObjectProtocol, ProtocolObject};
    use objc2::{define_class, msg_send, AnyThread};
    use objc2_foundation::{NSBundle, NSError, NSString};
    use objc2_user_notifications::{
        UNAuthorizationOptions, UNMutableNotificationContent, UNNotification,
        UNNotificationPresentationOptions, UNNotificationRequest, UNUserNotificationCenter,
        UNUserNotificationCenterDelegate,
    };

    define_class!(
        // Lets banners appear even while the dashboard is the front app.
        #[unsafe(super(NSObject))]
        #[name = "UtkuNotificationDelegate"]
        struct Delegate;

        unsafe impl NSObjectProtocol for Delegate {}

        unsafe impl UNUserNotificationCenterDelegate for Delegate {
            #[unsafe(method(userNotificationCenter:willPresentNotification:withCompletionHandler:))]
            fn will_present(
                &self,
                _center: &UNUserNotificationCenter,
                _notification: &UNNotification,
                handler: &block2::DynBlock<dyn Fn(UNNotificationPresentationOptions)>,
            ) {
                handler.call((UNNotificationPresentationOptions::Banner | UNNotificationPresentationOptions::List,));
            }
        }
    );

    impl Delegate {
        fn new() -> Retained<Self> {
            let this = Self::alloc().set_ivars(());
            unsafe { msg_send![super(this), init] }
        }
    }

    /// UserNotifications only works inside a real .app bundle (not a bare dev binary).
    fn in_app_bundle() -> bool {
        let bundle = NSBundle::mainBundle();
        bundle.bundleIdentifier().is_some() && bundle.bundlePath().to_string().ends_with(".app")
    }

    pub fn install() {
        if !in_app_bundle() {
            return;
        }
        let delegate = Delegate::new();
        UNUserNotificationCenter::currentNotificationCenter()
            .setDelegate(Some(ProtocolObject::from_ref(&*delegate)));
        std::mem::forget(delegate); // the center only keeps a weak reference: keep it alive
    }

    pub fn request_permission() {
        if !in_app_bundle() {
            return;
        }
        let done = RcBlock::new(|_granted: Bool, _err: *mut NSError| {});
        UNUserNotificationCenter::currentNotificationCenter()
            .requestAuthorizationWithOptions_completionHandler(UNAuthorizationOptions::Alert, &done);
    }

    pub fn show(title: &str, body: &str) {
        if !in_app_bundle() {
            return;
        }
        let content = UNMutableNotificationContent::new();
        content.setTitle(&NSString::from_str(title));
        content.setBody(&NSString::from_str(body));
        // No notification sound: the dashboard plays its own soft beep.
        let request = UNNotificationRequest::requestWithIdentifier_content_trigger(
            &NSString::from_str("utku-timer-done"),
            &content,
            None,
        );
        UNUserNotificationCenter::currentNotificationCenter()
            .addNotificationRequest_withCompletionHandler(&request, None);
    }
}

const TITLE: &str = "⏰ Time's up!";
const BODY: &str = "Your focus timer finished.";

/// Called once at startup.
pub fn install() {
    #[cfg(target_os = "macos")]
    mac::install();
}

/// The first time you start the timer: macOS asks "Allow notifications?" once.
#[tauri::command]
pub fn prepare_notifications() {
    #[cfg(target_os = "macos")]
    mac::request_permission();
}

/// Native "time's up" notification (fixed text; the page can't change it).
#[tauri::command]
pub fn notify_timer_done(app: tauri::AppHandle) {
    #[cfg(target_os = "macos")]
    {
        let _ = &app;
        mac::show(TITLE, BODY);
    }
    #[cfg(not(target_os = "macos"))]
    {
        use tauri_plugin_notification::NotificationExt;
        let _ = app.notification().builder().title(TITLE).body(BODY).show();
    }
}
