import SwiftUI

/// Deleting the account, from Settings or, before there's a buddy, from onboarding. It takes the password again.
struct DeleteAccountSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss

    @State private var password = ""
    @State private var failure: String?
    @State private var deleting = false
    @FocusState private var passwordFocused: Bool

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    VStack(alignment: .leading, spacing: 12) {
                        Image(systemName: "trash.fill")
                            .font(.title3.weight(.semibold))
                            .foregroundStyle(.red)
                            .frame(width: 48, height: 48)
                            .background(Color.red.opacity(0.12), in: Circle())
                            .accessibilityHidden(true)
                        Text("Delete your account?").font(.brandTitle3)
                        Text("This deletes your account and everything in it right away: your tasks, repeating tasks, streaks and activity. It can't be undone.")
                            .foregroundStyle(.secondary)
                        if let buddy = model.me?.buddy {
                            Text("\(buddy.name) will be unpaired. Their own tasks and streak stay.")
                                .foregroundStyle(.secondary)
                        }
                    }
                    .padding(.vertical, 6)
                    .surfaceRow()
                }

                Section {
                    SecureField("Password", text: $password)
                        .textContentType(.password)
                        .submitLabel(.go)
                        .focused($passwordFocused)
                        .onSubmit(delete)
                        // Not when a wrong password is cleared out, only once they type again.
                        .onChange(of: password) { _, value in if !value.isEmpty { failure = nil } }
                        .surfaceRow()
                } header: {
                    Text("Your password")
                } footer: {
                    if let failure {
                        Label(failure, systemImage: "exclamationmark.circle.fill")
                            .labelStyle(TightLabelStyle())
                            .foregroundStyle(.red)
                    } else {
                        Text("Forgot it? Sign out, then choose Forgot Password on the sign-in screen.")
                    }
                }

                Section {
                    Button(role: .destructive, action: delete) {
                        HStack {
                            Spacer()
                            if deleting { ProgressView() } else { Text("Delete Account") }
                            Spacer()
                        }
                    }
                    .foregroundStyle(.red)
                    .disabled(password.isEmpty || deleting)
                    .surfaceRow()
                }
            }
            .appBackground()
            .navigationTitle("Delete Account")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel", systemImage: "xmark") { dismiss() }
                        .disabled(deleting)
                }
            }
        }
        .interactiveDismissDisabled(deleting)
        .onAppear { passwordFocused = true }
    }

    private func delete() {
        guard !password.isEmpty, !deleting else { return }
        deleting = true
        failure = nil
        Task {
            do {
                try await model.deleteAccount(password: password)
                // The app is back on the welcome screen and this sheet is on its way out: it stays busy
                // until then, so there's nothing left to tap.
                return
            } catch let error as APIError where error.status == 403 {
                failure = error.message
                password = ""
                passwordFocused = true
                Haptics.warning()
            } catch {
                model.toasts.error(error)
            }
            deleting = false
        }
    }
}
