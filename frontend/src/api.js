const BASE_URL = (import.meta.env.VITE_API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

async function request(path, options = {}) {
    const res = await fetch(`${BASE_URL}${path}`, {
        headers: { "Content-Type": "application/json" },
        ...options,
    });
    if (!res.ok) {
        const text = await res.text();
        throw new Error(`API error ${res.status}: ${text}`);
    }
    return res.json();
}

export const api = {
    getUsers: () => request("/users"),
    createUser: (data) =>
        request("/users", { method: "POST", body: JSON.stringify(data) }),

    getAccounts: (userId) => request(`/users/${userId}/accounts`),
    createAccount: (data) =>
        request("/accounts", { method: "POST", body: JSON.stringify(data) }),

    getDiagnosis: (userId) => request(`/users/${userId}/diagnosis`),

    getActions: (userId) => request(`/users/${userId}/actions`),
    updateActionStatus: (actionId, status) =>
        request(`/actions/${actionId}`, {
            method: "PATCH",
            body: JSON.stringify({ status }),
        }),

    getDisputes: (userId) => request(`/users/${userId}/disputes`),
    createDispute: (data) =>
        request("/disputes", { method: "POST", body: JSON.stringify(data) }),
    updateDisputeStatus: (disputeId, status) =>
        request(`/disputes/${disputeId}`, {
            method: "PATCH",
            body: JSON.stringify({ status }),
        }),
};