import Capacitor
import SwiftUI

/// Status bar state that SwiftUI applies in `App.swift`. The bridge view controller sits inside a
/// UIHostingController, which doesn't ask its children about the status bar, so Capacitor's SystemBars
/// can't style or hide it here — SwiftUI has to.
final class NativeChrome: ObservableObject {
    static let shared = NativeChrome()

    /// Focus room full screen: no status bar, home indicator auto-hides.
    @Published var immersive = false
}

/// Native counterparts for the web app's theme, full screen and Screen Wake Lock, none of which
/// work in WKWebView on their own. Registered in `AppViewController`; the JS side lives in
/// `packages/web/src/lib/native.ts`.
@objc(NativeUIPlugin)
public class NativeUIPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeUIPlugin"
    public let jsName = "NativeUI"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setAppearance", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setImmersive", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setKeepAwake", returnType: CAPPluginReturnPromise),
    ]

    /// Follows the in-app theme instead of the system one: the status bar's default style, the keyboard,
    /// and the web view's `prefers-color-scheme`. "system" hands control back to the device.
    @objc func setAppearance(_ call: CAPPluginCall) {
        let style: UIUserInterfaceStyle
        switch call.getString("theme") {
        case "light": style = .light
        case "dark": style = .dark
        default: style = .unspecified
        }
        DispatchQueue.main.async {
            UIApplication.shared.connectedScenes
                .compactMap { $0 as? UIWindowScene }
                .flatMap(\.windows)
                .forEach { $0.overrideUserInterfaceStyle = style }
            call.resolve()
        }
    }

    @objc func setImmersive(_ call: CAPPluginCall) {
        let enabled = call.getBool("enabled", false)
        DispatchQueue.main.async {
            withAnimation(.easeInOut(duration: 0.2)) { NativeChrome.shared.immersive = enabled }
            call.resolve()
        }
    }

    @objc func setKeepAwake(_ call: CAPPluginCall) {
        let enabled = call.getBool("enabled", false)
        DispatchQueue.main.async {
            UIApplication.shared.isIdleTimerDisabled = enabled
            call.resolve()
        }
    }
}
