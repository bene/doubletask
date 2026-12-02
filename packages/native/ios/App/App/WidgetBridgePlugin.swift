import Capacitor
import WidgetKit

/// Lets the web app hand its session to the home screen widgets and ask them to refresh.
/// Registered in `AppViewController`; the JS side lives in `packages/web/src/lib/native.ts`.
@objc(WidgetBridgePlugin)
public class WidgetBridgePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetBridgePlugin"
    public let jsName = "WidgetBridge"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reload", returnType: CAPPluginReturnPromise),
    ]

    @objc func setSession(_ call: CAPPluginCall) {
        guard let apiUrl = call.getString("apiUrl"), let token = call.getString("token") else {
            call.reject("apiUrl and token are required")
            return
        }
        WidgetStore.saveSession(apiUrl: apiUrl, token: token)
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    @objc func clearSession(_ call: CAPPluginCall) {
        WidgetStore.clearSession()
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    @objc func reload(_ call: CAPPluginCall) {
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }
}
