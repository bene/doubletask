import SwiftUI
import Capacitor

@main
struct CapacitorApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate
    @StateObject private var chrome = NativeChrome.shared

    var body: some Scene {
        WindowGroup {
            CapacitorView()
                .ignoresSafeArea()
                // Shows around the keyboard while the Keyboard plugin resizes the web view.
                .background(Color(uiColor: .appBackground).ignoresSafeArea())
                .statusBarHidden(chrome.immersive)
                .persistentSystemOverlays(chrome.immersive ? .hidden : .automatic)
                .onOpenURL { url in
                    SceneDelegateProxy.shared.handle(openURL: url)
                }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    SceneDelegateProxy.shared.handle(userActivity: activity)
                }
        }
    }
}
