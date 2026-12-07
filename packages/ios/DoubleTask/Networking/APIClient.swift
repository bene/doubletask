import Foundation

struct APIError: LocalizedError {
    let message: String
    /// HTTP status, or 0 when the server couldn't be reached.
    let status: Int

    var errorDescription: String? { message }
    var isOffline: Bool { status == 0 }

    static let offline = APIError(message: "You're offline. Check your connection and try again.", status: 0)
}

/// Accepts any JSON response, for calls whose answer doesn't matter.
struct Ignored: Decodable {
    init(from decoder: Decoder) throws {}
}

/// Talks to the DoubleTask server (packages/worker/src/api) with a bearer token. The server only hands
/// out that token, in `X-Session-Token`, to clients that send `X-DoubleTask-Client: native`.
final class APIClient {
    var baseURL: URL
    var token: String?
    /// Called when the server rejects the session, e.g. after a password reset signed us out everywhere.
    var onUnauthorized: (() -> Void)?

    private let session: URLSession = {
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 20
        config.waitsForConnectivity = false
        config.httpCookieStorage = nil
        config.httpShouldSetCookies = false
        return URLSession(configuration: config)
    }()

    init(baseURL: URL, token: String?) {
        self.baseURL = baseURL
        self.token = token
    }

    func url(_ path: String) -> URL {
        let base = baseURL.absoluteString.hasSuffix("/") ? String(baseURL.absoluteString.dropLast()) : baseURL.absoluteString
        return URL(string: base + path)!
    }

    func get<T: Decodable>(_ path: String) async throws -> T {
        try await send("GET", path)
    }

    func post<T: Decodable>(_ path: String, _ body: [String: Any] = [:]) async throws -> T {
        try await send("POST", path, body: body)
    }

    func patch<T: Decodable>(_ path: String, _ body: [String: Any]) async throws -> T {
        try await send("PATCH", path, body: body)
    }

    func delete(_ path: String) async throws {
        let _: Ignored = try await send("DELETE", path)
    }

    /// A change to my tasks, whose answer doesn't matter. `madeAt` (epoch ms) is when it was made: the server
    /// judges it by the day and the plan deadline as they were then, so one made offline counts as it would have.
    func write(_ method: String, _ path: String, body: [String: Any]?, madeAt: Double?) async throws {
        let _: Ignored = try await send(method, path, body: body, madeAt: madeAt)
    }

    /// Sends a request to `/api{path}` and decodes the answer. A new session token, if the server issued one, is
    /// handed to `onToken`.
    func send<T: Decodable>(
        _ method: String, _ path: String, body: [String: Any]? = nil, madeAt: Double? = nil, onToken: ((String) -> Void)? = nil
    ) async throws -> T {
        var request = URLRequest(url: url("/api" + path))
        request.httpMethod = method
        request.setValue("native", forHTTPHeaderField: "X-DoubleTask-Client")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        if let madeAt { request.setValue(String(Int64(madeAt)), forHTTPHeaderField: "X-DoubleTask-Made-At") }
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
        }

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            throw APIError.offline
        }
        guard let http = response as? HTTPURLResponse else { throw APIError.offline }
        if let issued = http.value(forHTTPHeaderField: "X-Session-Token"), !issued.isEmpty { onToken?(issued) }

        guard (200..<300).contains(http.statusCode) else {
            let message = (try? JSONDecoder().decode(ServerMessage.self, from: data))?.message
            if http.statusCode == 401, token != nil, !path.hasPrefix("/auth/") { onUnauthorized?() }
            throw APIError(message: message ?? "Something went wrong. Please try again.", status: http.statusCode)
        }
        do {
            return try JSONDecoder().decode(T.self, from: data)
        } catch {
            #if DEBUG
            print("[api] Couldn't decode \(method) \(path) as \(T.self): \(error)")
            #endif
            throw APIError(message: "The server sent something unexpected. Is the app up to date?", status: http.statusCode)
        }
    }

    private struct ServerMessage: Decodable {
        let message: String?
    }
}

nonisolated extension Repeat {
    /// The rule as a JSON object for request bodies.
    var json: [String: Any] {
        guard let data = try? JSONEncoder().encode(self),
              let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
        else { return [:] }
        return object
    }
}
