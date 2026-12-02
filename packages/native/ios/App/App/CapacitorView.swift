import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        AppViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// Registers the app's own (non-npm) plugins with the bridge.
class AppViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(WidgetBridgePlugin())
        bridge?.registerPluginInstance(NativeUIPlugin())

        // Paint the app's own background (see packages/web/src/styles.css) until the page does,
        // instead of a white or black flash.
        let background = UIColor { traits in
            traits.userInterfaceStyle == .dark
                ? UIColor(red: 0x19 / 255, green: 0x16 / 255, blue: 0x22 / 255, alpha: 1)
                : UIColor(red: 0xf8 / 255, green: 0xf7 / 255, blue: 0xfc / 255, alpha: 1)
        }
        webView?.backgroundColor = background
        webView?.scrollView.backgroundColor = background
    }
}
