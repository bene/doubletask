import SwiftUI

extension AppModel {
    // MARK: - Signing in

    func signIn(email: String, password: String) async throws {
        var token: String?
        let me: Me = try await api.send("POST", "/auth/login", body: [
            "email": email.trimmingCharacters(in: .whitespaces),
            "password": password,
        ]) { token = $0 }
        guard let token else { throw APIError(message: "The server didn't start a session. Is it up to date?", status: 500) }
        startSession(token: token, me: me)
    }

    func signUp(name: String, email: String, password: String, inviteCode: String?) async throws {
        var token: String?
        var body: [String: Any] = [
            "name": name.trimmingCharacters(in: .whitespaces),
            "email": email.trimmingCharacters(in: .whitespaces),
            "password": password,
            "timezone": TimeZone.current.identifier,
        ]
        if let inviteCode { body["inviteCode"] = inviteCode }
        let me: Me = try await api.send("POST", "/auth/signup", body: body) { token = $0 }
        guard let token else { throw APIError(message: "The server didn't start a session. Is it up to date?", status: 500) }
        // Joined through an invite: paired already, so the next step is "Stay in sync".
        showsPairedWelcome = me.buddy != nil
        startSession(token: token, me: me)
        if me.buddy != nil { celebrate() }
    }

    func forgotPassword(email: String) async throws {
        let _: Ignored = try await api.post("/auth/forgot-password", ["email": email.trimmingCharacters(in: .whitespaces)])
    }

    func signOut() async {
        await system.unregisterPush()
        let _: Ignored? = try? await api.post("/auth/logout")
        resetSession()
    }

    /// Deletes the account for good. The server asks for the password again, and drops this iPhone's push
    /// registration along with everything else.
    func deleteAccount(password: String) async throws {
        isDeletingAccount = true
        defer { isDeletingAccount = false }
        let _: Ignored = try await api.send("DELETE", "/me", body: ["password": password])
        resetSession()
        toasts.success("Your account was deleted", message: "Thanks for doubling up.")
    }

    // MARK: - Buddy

    func invitePreview(_ code: String) async throws -> InvitePreview {
        try await api.get("/invite/\(code.uppercased())")
    }

    var inviteLink: URL? {
        me.map { api.url("/join/\($0.inviteCode)") }
    }

    func pair(code: String) async throws {
        let next: Me = try await api.post("/buddy/pair", ["code": code.uppercased()])
        applyMe(next)
    }

    func unpair() async {
        do {
            let next: Me = try await api.post("/buddy/unpair")
            serverOverview = nil
            overview = nil
            histories = [:]
            applyMe(next)
        } catch {
            toasts.error(error)
        }
    }

    // MARK: - Profile

    func saveProfile(name: String? = nil, timezone: String? = nil, prefs: [String: Bool]? = nil) async {
        var body: [String: Any] = [:]
        if let name { body["name"] = name }
        if let timezone { body["timezone"] = timezone }
        if let prefs { body["prefs"] = prefs }
        do {
            let next: Me = try await api.patch("/me", body)
            applyMe(next)
            await loadOverview()
        } catch {
            toasts.error(error)
        }
    }

    /// Flips one notification preference right away; reverts if the server says no.
    func setPref(_ key: WritableKeyPath<Prefs, Bool>, _ name: String, _ value: Bool) {
        guard var next = me else { return }
        next.prefs[keyPath: key] = value
        applyMe(next)
        Task { await saveProfile(prefs: [name: value]) }
    }

    func resendVerification() async {
        do {
            let _: Ignored = try await api.post("/auth/resend-verification")
            toasts.success("Sent! Check your inbox", message: "The link works for 24 hours.")
        } catch {
            toasts.warning(error.localizedDescription)
            // Maybe it's confirmed already, on another device.
            try? await loadMe()
        }
    }

    // MARK: - Activity

    func markActivityRead() {
        guard unreadActivity > 0 else { return }
        activity = activity.map { var a = $0; a.read = true; return a }
        Task { let _: Ignored? = try? await api.post("/activity/read") }
    }
}
