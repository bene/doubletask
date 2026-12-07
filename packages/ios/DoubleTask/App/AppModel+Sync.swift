import Network
import SwiftUI

/// How a change to my tasks went.
enum WriteResult {
    case sent
    /// The server couldn't be reached: it waits in the outbox and goes out when the connection is back.
    case queued
    /// The server said no (the plan locked meanwhile, the day is over…). It's taken off my boards again.
    case refused(APIError)
}

/// Changes to my tasks go through the outbox: they show right away, go to the server one after another in the
/// order they were made, and wait (also across launches) while it can't be reached. What's shown is the
/// server's last overview with every change it doesn't have yet laid on top, as the web app's pending.ts does.
extension AppModel {
    /// Shows `change` on my boards and sends it once the changes before it are through. `then` hears how it went.
    func commit(_ change: TaskChange, madeAt: Double = Date.now.ms, animation: Animation? = nil, then: ((WriteResult) -> Void)? = nil) {
        withAnimation(animation) { overview = overview.map(change.applied(to:)) }
        if let overview { system.overviewChanged(overview) }
        let id = outbox.append(change, madeAt: madeAt)
        if let then { writeCallbacks[id] = then }
        flush()
    }

    /// The server's overview with my unsent changes, and the sent ones it may not show yet, on top.
    func overlaid(_ base: Overview) -> Overview {
        (confirming.map(\.change) + outbox.entries.map(\.change)).reduce(base) { $1.applied(to: $0) }
    }

    /// Whether to tell people their changes haven't reached the server.
    var showsSyncBanner: Bool {
        isOffline || (hasUnsyncedChanges && !outbox.isEmpty)
    }

    /// Sends what's waiting, unless that's already happening.
    func flush() {
        guard !isFlushing, api.token != nil, !outbox.isEmpty else { return }
        isFlushing = true
        Task { await drainOutbox() }
    }

    private func drainOutbox() async {
        var sent: [TaskChange] = []
        var refused: [(PendingChange, APIError)] = []
        var stalled = false

        while let entry = outbox.entries.first {
            let request = entry.change.request
            do {
                try await api.write(request.method, request.path, body: request.body, madeAt: entry.madeAt)
                outbox.remove(entry.id)
                writeGeneration += 1
                confirming.append((entry.change, writeGeneration))
                sent.append(entry.change)
                writeCallbacks.removeValue(forKey: entry.id)?(.sent)
            } catch let error as APIError where error.status == 401 {
                // Signed out: `resetSession` has let go of everything already.
                break
            } catch let error as APIError where error.isOffline || error.status >= 500 {
                if error.isOffline {
                    isOffline = true
                } else if outbox.recordFailure(entry.id) >= Self.maxServerFailures {
                    // The server keeps failing on this one: don't let it hold up the rest.
                    outbox.remove(entry.id)
                    refused.append((entry, error))
                    writeCallbacks.removeValue(forKey: entry.id)?(.refused(error))
                    continue
                }
                stalled = true
                break
            } catch {
                let error = error as? APIError ?? APIError(message: error.localizedDescription, status: 400)
                outbox.remove(entry.id)
                refused.append((entry, error))
                writeCallbacks.removeValue(forKey: entry.id)?(.refused(error))
            }
        }
        // Nothing above may wait between the loop's last look at the outbox and this, or a change made in
        // between would be stranded.
        isFlushing = false

        if stalled {
            let first = !hasUnsyncedChanges
            hasUnsyncedChanges = true
            outbox.markDeferred()
            let waiting = writeCallbacks
            writeCallbacks = [:]
            if first && isOffline {
                toasts.show("You're offline", message: "Your changes are saved and sync when you're back.", symbol: "wifi.slash")
            }
            for callback in waiting.values { callback(.queued) }
        } else if outbox.isEmpty {
            if hasUnsyncedChanges && !sent.isEmpty { toasts.success("Back online", message: "Your changes are synced.") }
            hasUnsyncedChanges = false
        }

        if !refused.isEmpty {
            // Take them off my boards now; the reload below catches up with anything else.
            if let serverOverview { setOverview(overlaid(serverOverview)) }
            report(refused)
        }
        if !sent.isEmpty || !refused.isEmpty {
            await loadOverview()
            if sent.contains(where: \.touchesRepeats) { await loadSeries() }
            if histories[.me] != nil { await loadHistory(.me) }
        }
    }

    private static let maxServerFailures = 5

    private func report(_ refused: [(PendingChange, APIError)]) {
        guard let (entry, error) = refused.last else { return }
        if refused.count > 1 {
            toasts.warning("\(Format.plural(refused.count, "change")) couldn't be saved", message: error.localizedDescription)
        } else if entry.deferred, let title = title(of: entry.change) {
            toasts.warning("“\(title)” couldn't be synced", message: error.localizedDescription)
        } else {
            // Made a moment ago: the message says it all, as for any failed action.
            return toasts.error(error)
        }
        Haptics.warning()
    }

    private func title(of change: TaskChange) -> String? {
        switch change {
        case let .add(_, _, title, _, _, _): return title
        case let .update(_, _, title?, _, _, _): return title
        default:
            guard let id = change.taskId, let me = serverOverview?.me ?? overview?.me else { return nil }
            return (me.today.tasks + me.tomorrow.tasks).first { $0.id == id }?.title
        }
    }

    // MARK: - Connectivity

    /// Watches the network, so changes go out as soon as it's back.
    func watchConnectivity() {
        pathMonitor.pathUpdateHandler = { [weak self] path in
            let online = path.status == .satisfied
            Task { @MainActor in self?.connectivityChanged(online: online) }
        }
        pathMonitor.start(queue: .main)
    }

    private func connectivityChanged(online: Bool) {
        // The first update is how things are at launch, which `launch()` takes care of.
        defer { pathIsOnline = online }
        guard let before = pathIsOnline, before != online, api.token != nil, phase != .launching else { return }
        if online {
            guard isActive else { return }
            connectLive()
            flush()
            Task { await refreshAll() }
        } else {
            isOffline = true
        }
    }

    // MARK: - Share extension

    /// Tasks added from the share sheet while the server couldn't be reached: they join my own changes.
    func collectSharedTasks() {
        guard api.token != nil else { return SharedInbox.clear() }
        for item in SharedInbox.take() {
            commit(.add(id: item.id, date: item.date, title: item.title, rule: nil, seriesId: nil, at: item.createdAt), madeAt: item.createdAt)
        }
    }
}
