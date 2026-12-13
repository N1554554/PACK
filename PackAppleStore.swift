import StoreKit

@objc(PackBridgeViewController)
class PackBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(PackAppleStore())
    }
}

@objc(PackAppleStore)
final class PackAppleStore: CAPPlugin, CAPBridgedPlugin {
    let identifier = "PackAppleStore"
    let jsName = "PackAppleStore"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "products", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "unfinished", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "finish", returnType: CAPPluginReturnPromise)
    ].compactMap { $0 }
    private let ids: Set<String> = [
        "com.verrevalox.pack.gems100", "com.verrevalox.pack.gems600",
        "com.verrevalox.pack.gems1300", "com.verrevalox.pack.gems3750",
        "com.verrevalox.pack.gems8500", "com.verrevalox.pack.gems20000",
        "com.verrevalox.pack.eonablessing"
    ]
    private var updates: Task<Void, Never>?
    @MainActor private var purchasing = false

    override func load() {
        updates = Task { [weak self] in
            for await result in StoreKit.Transaction.updates {
                guard let self = self else { return }
                if case .verified(let transaction) = result, self.ids.contains(transaction.productID) {
                    await MainActor.run { self.notifyListeners("purchaseReady", data: [:]) }
                }
            }
        }
    }
    deinit { updates?.cancel() }

    @objc func products(_ call: CAPPluginCall) {
        Task { @MainActor in
            do {
                let products = try await Product.products(for: ids)
                let rows: [[String: Any]] = products.filter { $0.type == .consumable }.map {
                    ["id": $0.id, "name": $0.displayName, "price": $0.displayPrice]
                }
                call.resolve(["products": rows, "canPay": AppStore.canMakePayments])
            } catch { call.reject("Apple’s product catalog could not be loaded.", "CATALOG_FAILED") }
        }
    }

    @objc func purchase(_ call: CAPPluginCall) {
        guard let id = call.getString("productId"), ids.contains(id),
              let raw = call.getString("accountId"), let account = UUID(uuidString: raw) else {
            call.reject("Sign in to PACK before purchasing.", "BAD_PURCHASE")
            return
        }
        Task { @MainActor in
            guard !purchasing else { call.reject("A purchase is already in progress.", "BUSY"); return }
            guard AppStore.canMakePayments else { call.reject("Purchases are disabled on this device.", "DISALLOWED"); return }
            purchasing = true
            defer { purchasing = false }
            do {
                guard let product = try await Product.products(for: [id]).first, product.type == .consumable else {
                    call.reject("This item is not available from Apple.", "UNAVAILABLE")
                    return
                }
                switch try await product.purchase(options: [.appAccountToken(account)]) {
                case .success(let result):
                    guard case .verified(let tx) = result, tx.appAccountToken == account,
                          tx.productID == id, tx.revocationDate == nil else {
                        call.reject("Purchase verification is pending. Use Recover Purchases.", "VERIFY")
                        return
                    }
                    call.resolve(["status": "verified", "id": String(tx.id), "receipt": result.jwsRepresentation])
                case .pending: call.resolve(["status": "pending"])
                case .userCancelled: call.resolve(["status": "cancelled"])
                @unknown default: call.reject("Unknown Apple purchase state. Use Recover Purchases.", "UNKNOWN")
                }
            } catch { call.reject("Apple couldn’t complete the purchase. Check Recover Purchases before trying again.", "STORE_ERROR") }
        }
    }

    @objc func unfinished(_ call: CAPPluginCall) {
        guard let raw = call.getString("accountId"), let account = UUID(uuidString: raw) else {
            call.reject("Sign in to PACK first.", "BAD_ACCOUNT")
            return
        }
        Task { @MainActor in
            var rows: [[String: String]] = []
            for await result in StoreKit.Transaction.unfinished {
                if case .verified(let tx) = result, tx.appAccountToken == account,
                   ids.contains(tx.productID), tx.revocationDate == nil {
                    rows.append(["id": String(tx.id), "receipt": result.jwsRepresentation])
                }
                if rows.count >= 25 { break }
            }
            call.resolve(["transactions": rows])
        }
    }

    @objc func finish(_ call: CAPPluginCall) {
        guard let raw = call.getString("accountId"), let account = UUID(uuidString: raw),
              let id = call.getString("id").flatMap({ UInt64($0) }) else {
            call.reject("Invalid purchase reference.", "BAD_TRANSACTION")
            return
        }
        Task { @MainActor in
            for await result in StoreKit.Transaction.unfinished {
                if case .verified(let tx) = result, tx.id == id, tx.appAccountToken == account, ids.contains(tx.productID) {
                    await tx.finish()
                    call.resolve()
                    return
                }
            }
            call.resolve()
        }
    }
}
