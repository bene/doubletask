import SwiftUI

/// Signed out: the welcome screen, then sign up, sign in or reset your password.
struct WelcomeFlow: View {
    @Environment(AppModel.self) private var model
    @State private var path: [AuthRoute] = []
    /// An invite opened while signed out: sign-up pairs you right away; sign-in offers to afterwards.
    @State private var invite: String?
    @State private var editingServer = false

    var body: some View {
        NavigationStack(path: $path) {
            WelcomeScreen(path: $path)
                .toolbar {
                    ToolbarItem(placement: .topBarTrailing) {
                        Menu("More", systemImage: "ellipsis") {
                            Button("Server…", systemImage: "server.rack") { editingServer = true }
                        }
                    }
                }
                .navigationDestination(for: AuthRoute.self) { route in
                    switch route {
                    case .signUp: SignUpView(invite: invite, path: $path)
                    case .signIn: SignInView(invite: invite, path: $path)
                    case let .forgot(email): ForgotPasswordView(email: email)
                    }
                }
        }
        .tint(Palette.accent)
        .sheet(isPresented: $editingServer) { ServerSheet() }
        .onChange(of: model.pendingInvite, initial: true) { _, code in
            guard let code else { return }
            invite = code
            model.pendingInvite = nil
            path = [.signUp]
        }
    }
}

enum AuthRoute: Hashable {
    case signUp, signIn
    case forgot(email: String)
}

// MARK: - Welcome

private struct WelcomeScreen: View {
    @Binding var path: [AuthRoute]
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var appeared = false

    private let points: [(icon: String, title: String, body: String)] = [
        ("calendar.badge.clock", "Plan by 10 PM", "Both of you commit to tomorrow's tasks the night before."),
        ("person.2.fill", "Work side by side", "See what your buddy is working on, live — and cheer them on."),
        ("flame.fill", "Keep the streak", "Finish every planned task to grow your streak, together."),
    ]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 36) {
                VStack(alignment: .leading, spacing: 20) {
                    LogoMark()
                        .frame(width: 72, height: 72)
                        .scaleEffect(appeared || reduceMotion ? 1 : 0.6)
                        .opacity(appeared || reduceMotion ? 1 : 0)
                    VStack(alignment: .leading, spacing: 0) {
                        Text("Get things done.")
                        Text("Together.")
                            .foregroundStyle(LinearGradient(colors: [Palette.accent, Palette.buddy], startPoint: .leading, endPoint: .trailing))
                    }
                    .font(.brand(40, .extraBold, relativeTo: .largeTitle))
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                    .accessibilityElement(children: .combine)
                    .accessibilityAddTraits(.isHeader)
                    Text("Body doubling for two: plan tomorrow together, then get it done side by side.")
                        .font(.body)
                        .foregroundStyle(.secondary)
                }

                VStack(alignment: .leading, spacing: 22) {
                    ForEach(Array(points.enumerated()), id: \.offset) { index, point in
                        HStack(alignment: .top, spacing: 16) {
                            Image(systemName: point.icon)
                                .font(.title3)
                                .foregroundStyle(index == 1 ? Palette.buddy : index == 2 ? Palette.flame : Palette.accent)
                                .frame(width: 48, height: 48)
                                .background(.background.secondary, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                            VStack(alignment: .leading, spacing: 2) {
                                Text(point.title).font(.brandHeadline)
                                Text(point.body).foregroundStyle(.secondary)
                            }
                        }
                        .offset(y: appeared || reduceMotion ? 0 : 16)
                        .opacity(appeared || reduceMotion ? 1 : 0)
                        .animation(.smooth(duration: 0.6).delay(0.15 + Double(index) * 0.08), value: appeared)
                    }
                }
            }
            .padding(.horizontal, 28)
            .padding(.top, 12)
            .padding(.bottom, 24)
            .frame(maxWidth: 520, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .scrollBounceBehavior(.basedOnSize)
        .background { WelcomeBackdrop() }
        .safeAreaBar(edge: .bottom) {
            VStack(spacing: 10) {
                Button {
                    path.append(.signUp)
                } label: {
                    Text("Create Account").frame(maxWidth: .infinity)
                }
                .buttonStyle(.glassProminent)
                Button {
                    path.append(.signIn)
                } label: {
                    Text("I Have an Account").frame(maxWidth: .infinity)
                }
                .buttonStyle(.glass)
            }
            .font(.headline)
            .controlSize(.large)
            .padding(.horizontal, 28)
            .padding(.bottom, 8)
            .frame(maxWidth: 520)
        }
        .onAppear {
            withAnimation(.spring(duration: 0.7, bounce: 0.35)) { appeared = true }
        }
    }
}

/// Two soft glows, you and your buddy, behind the welcome screen.
private struct WelcomeBackdrop: View {
    var body: some View {
        GeometryReader { geo in
            ZStack {
                Palette.background
                Circle()
                    .fill(Palette.accent.opacity(0.28))
                    .frame(width: geo.size.width * 1.1)
                    .blur(radius: 90)
                    .offset(x: -geo.size.width * 0.45, y: -geo.size.height * 0.35)
                Circle()
                    .fill(Palette.buddy.opacity(0.22))
                    .frame(width: geo.size.width * 1.1)
                    .blur(radius: 100)
                    .offset(x: geo.size.width * 0.5, y: geo.size.height * 0.38)
            }
        }
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }
}

// MARK: - Shared pieces

/// Big title and a line of explanation at the top of each auth screen.
private struct AuthHeader: View {
    let title: String
    let message: String
    var systemImage: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let systemImage {
                Image(systemName: systemImage)
                    .font(.title)
                    .foregroundStyle(Palette.accent)
                    .frame(width: 60, height: 60)
                    .background(Palette.soft(.me), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .padding(.bottom, 8)
            }
            Text(title).font(.brand(32, .extraBold, relativeTo: .largeTitle)).accessibilityAddTraits(.isHeader)
            Text(message).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// A text field in a rounded well, with an icon.
private struct AuthField: View {
    let systemImage: String
    let placeholder: String
    @Binding var text: String
    var secure = false

    @State private var revealed = false

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: systemImage)
                .foregroundStyle(.secondary)
                .frame(width: 22)
                .accessibilityHidden(true)
            Group {
                if secure && !revealed {
                    SecureField(placeholder, text: $text)
                } else {
                    TextField(placeholder, text: $text)
                }
            }
            .frame(minHeight: 24)
            if secure {
                Button {
                    revealed.toggle()
                } label: {
                    Image(systemName: revealed ? "eye.slash" : "eye").foregroundStyle(.secondary)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(revealed ? "Hide password" : "Show password")
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 15)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(Color(.separator).opacity(0.5), lineWidth: 0.5))
    }
}

private struct ErrorBanner: View {
    let message: String

    var body: some View {
        Label(message, systemImage: "exclamationmark.triangle.fill")
            .font(.subheadline.weight(.medium))
            .foregroundStyle(.red)
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.red.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .transition(.move(edge: .top).combined(with: .opacity))
    }
}

/// The full-width primary button with a spinner while busy.
private struct PrimaryButton: View {
    let title: String
    let busy: Bool
    var disabled = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            ZStack {
                Text(title).opacity(busy ? 0 : 1)
                if busy { ProgressView().tint(.white) }
            }
            .font(.headline)
            .frame(maxWidth: .infinity)
        }
        .buttonStyle(.glassProminent)
        .controlSize(.large)
        .disabled(busy || disabled)
    }
}

private struct AuthScroll<Content: View>: View {
    @ViewBuilder var content: () -> Content

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                content()
            }
            .padding(.horizontal, 24)
            .padding(.vertical, 12)
            .frame(maxWidth: 460)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Palette.background.ignoresSafeArea())
        .navigationBarTitleDisplayMode(.inline)
    }
}

// MARK: - Sign up

private struct SignUpView: View {
    @Environment(AppModel.self) private var model
    let invite: String?
    @Binding var path: [AuthRoute]

    private enum Field { case name, email, password }

    @State private var name = ""
    @State private var email = ""
    @State private var password = ""
    @State private var inviter: InvitePreview?
    @State private var busy = false
    @State private var error: String?
    @FocusState private var focus: Field?

    private var valid: Bool {
        !name.trimmingCharacters(in: .whitespaces).isEmpty && email.contains("@") && password.count >= Limits.passwordMin
    }

    var body: some View {
        AuthScroll {
            if let inviter, inviter.available {
                HStack(spacing: 12) {
                    Avatar(name: inviter.name, who: .buddy, size: 44)
                    Text("**\(inviter.name)** wants you as their buddy. Create your account and you'll be paired right away.")
                        .font(.subheadline)
                }
                .padding(14)
                .background(Palette.soft(.buddy), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                .transition(.scale(scale: 0.95).combined(with: .opacity))
            }

            AuthHeader(
                title: "Create your account",
                message: inviter?.available == true ? "One step and you're in." : "Next, you'll add your buddy."
            )

            if let error { ErrorBanner(message: error) }

            VStack(spacing: 10) {
                AuthField(systemImage: "person", placeholder: "Your name", text: $name)
                    .textContentType(.givenName)
                    .submitLabel(.next)
                    .focused($focus, equals: .name)
                    .onSubmit { focus = .email }
                AuthField(systemImage: "envelope", placeholder: "Email", text: $email)
                    .textContentType(.emailAddress)
                    .keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .submitLabel(.next)
                    .focused($focus, equals: .email)
                    .onSubmit { focus = .password }
                AuthField(systemImage: "lock", placeholder: "Password", text: $password, secure: true)
                    .textContentType(.newPassword)
                    .submitLabel(.go)
                    .focused($focus, equals: .password)
                    .onSubmit(submit)
                Text("At least \(Limits.passwordMin) characters.")
                    .font(.footnote)
                    .foregroundStyle(password.isEmpty || password.count >= Limits.passwordMin ? Color.secondary : Color.orange)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 4)
            }
            .onChange(of: name) { _, value in
                if value.count > Limits.nameMax { name = String(value.prefix(Limits.nameMax)) }
            }

            PrimaryButton(title: inviter?.available == true ? "Join \(inviter!.name)" : "Continue", busy: busy, disabled: !valid, action: submit)

            HStack(spacing: 4) {
                Text("Already have an account?").foregroundStyle(.secondary)
                Button("Sign In") { path = [.signIn] }.fontWeight(.semibold)
            }
            .font(.subheadline)
            .frame(maxWidth: .infinity)
            .padding(.top, 8)
        }
        .animation(.smooth, value: error)
        .animation(.smooth, value: inviter?.name)
        .task(id: invite) {
            guard let invite else { return }
            inviter = try? await model.invitePreview(invite)
        }
    }

    private func submit() {
        guard valid, !busy else { return }
        focus = nil
        busy = true
        error = nil
        Task {
            do {
                try await model.signUp(name: name, email: email, password: password, inviteCode: inviter?.available == true ? invite : nil)
            } catch {
                self.error = error.localizedDescription
                Haptics.warning()
            }
            busy = false
        }
    }
}

// MARK: - Sign in

private struct SignInView: View {
    @Environment(AppModel.self) private var model
    let invite: String?
    @Binding var path: [AuthRoute]

    private enum Field { case email, password }

    @State private var email = ""
    @State private var password = ""
    @State private var busy = false
    @State private var error: String?
    @FocusState private var focus: Field?

    var body: some View {
        AuthScroll {
            AuthHeader(title: "Welcome back", message: "Your buddy's been busy. Let's catch up.")

            if let error { ErrorBanner(message: error) }

            VStack(spacing: 10) {
                AuthField(systemImage: "envelope", placeholder: "Email", text: $email)
                    .textContentType(.username)
                    .keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .submitLabel(.next)
                    .focused($focus, equals: .email)
                    .onSubmit { focus = .password }
                AuthField(systemImage: "lock", placeholder: "Password", text: $password, secure: true)
                    .textContentType(.password)
                    .submitLabel(.go)
                    .focused($focus, equals: .password)
                    .onSubmit(submit)
                Button("Forgot password?") { path.append(.forgot(email: email)) }
                    .font(.subheadline.weight(.semibold))
                    .frame(maxWidth: .infinity, alignment: .trailing)
                    .padding(.horizontal, 4)
            }

            PrimaryButton(title: "Sign In", busy: busy, disabled: !email.contains("@") || password.isEmpty, action: submit)

            HStack(spacing: 4) {
                Text("New to DoubleTask?").foregroundStyle(.secondary)
                Button("Create an Account") { path = [.signUp] }.fontWeight(.semibold)
            }
            .font(.subheadline)
            .frame(maxWidth: .infinity)
            .padding(.top, 8)
        }
        .animation(.smooth, value: error)
        .onAppear { focus = .email }
    }

    private func submit() {
        guard email.contains("@"), !password.isEmpty, !busy else { return }
        focus = nil
        busy = true
        error = nil
        Task {
            do {
                try await model.signIn(email: email, password: password)
                // Came from an invite: offer to pair once we're in.
                if let invite, model.me?.buddy == nil { model.pendingInvite = invite }
            } catch {
                self.error = error.localizedDescription
                Haptics.warning()
            }
            busy = false
        }
    }
}

// MARK: - Forgot password

private struct ForgotPasswordView: View {
    @Environment(AppModel.self) private var model
    @State var email: String

    @State private var sent: (to: String, at: Date)?
    @State private var busy = false
    @State private var error: String?
    @FocusState private var focused: Bool

    private static let resendAfter: TimeInterval = 60

    var body: some View {
        AuthScroll {
            if let sent {
                AuthHeader(
                    title: "Check your inbox",
                    message: "If there's an account for \(sent.to), we've sent it a link to choose a new password. The link works for an hour.",
                    systemImage: "envelope.badge"
                )
                if let error { ErrorBanner(message: error) }
                Ticking(interval: 1) { now in
                    let wait = Int((sent.at.addingTimeInterval(Self.resendAfter).timeIntervalSince(now)).rounded(.up))
                    Button {
                        send(sent.to)
                    } label: {
                        Text(wait > 0 ? "Send It Again in \(wait)s" : "Send It Again")
                            .monospacedDigit()
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.glass)
                    .controlSize(.large)
                    .disabled(wait > 0 || busy)
                }
            } else {
                AuthHeader(title: "Forgot your password?", message: "No worries. Enter your email and we'll send you a link to choose a new one.")
                if let error { ErrorBanner(message: error) }
                AuthField(systemImage: "envelope", placeholder: "Email", text: $email)
                    .textContentType(.emailAddress)
                    .keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .submitLabel(.send)
                    .focused($focused)
                    .onSubmit { send(email) }
                PrimaryButton(title: "Send Reset Link", busy: busy, disabled: !email.contains("@")) { send(email) }
            }
        }
        .animation(.smooth, value: sent?.at)
        .animation(.smooth, value: error)
        .onAppear { if email.isEmpty { focused = true } }
    }

    private func send(_ to: String) {
        let to = to.trimmingCharacters(in: .whitespaces)
        guard to.contains("@"), !busy else { return }
        busy = true
        error = nil
        Task {
            do {
                try await model.forgotPassword(email: to)
                sent = (to, .now)
            } catch {
                self.error = error.localizedDescription
            }
            busy = false
        }
    }
}

// MARK: - Server

/// Point the app at another DoubleTask server: a self-hosted one, or your Mac while developing.
private struct ServerSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var address = ""
    @State private var checking = false
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("https://doubletask.app", text: $address)
                        .keyboardType(.URL)
                        .textContentType(.URL)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .onSubmit(save)
                } footer: {
                    if let error {
                        Text(error).foregroundStyle(.red)
                    } else {
                        Text("Only change this if you run your own DoubleTask server.")
                    }
                }
                if address != AppModel.defaultServerURL.absoluteString {
                    Section {
                        Button("Use \(AppModel.defaultServerURL.host() ?? "the Default Server")") {
                            address = AppModel.defaultServerURL.absoluteString
                        }
                    }
                }
            }
            .navigationTitle("Server")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel", systemImage: "xmark") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    if checking {
                        ProgressView()
                    } else {
                        Button("Save", systemImage: "checkmark", action: save)
                            .buttonStyle(.glassProminent)
                    }
                }
            }
        }
        .presentationDetents([.medium])
        .onAppear { address = model.serverURL.absoluteString }
    }

    private func save() {
        var text = address.trimmingCharacters(in: .whitespacesAndNewlines)
        if !text.contains("://") { text = "https://" + text }
        while text.hasSuffix("/") { text.removeLast() }
        guard let url = URL(string: text), let scheme = url.scheme, ["http", "https"].contains(scheme), url.host() != nil else {
            error = "That doesn't look like a web address."
            return
        }
        checking = true
        error = nil
        Task {
            // Make sure there's a DoubleTask server there before switching.
            var request = URLRequest(url: url.appending(path: "api/health"))
            request.timeoutInterval = 8
            let ok = ((try? await URLSession.shared.data(for: request))?.1 as? HTTPURLResponse)?.statusCode == 200
            checking = false
            if ok {
                model.setServer(url)
                dismiss()
            } else {
                error = "Couldn't reach a DoubleTask server at \(url.host() ?? text)."
            }
        }
    }
}
