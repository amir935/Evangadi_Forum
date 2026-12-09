import { apiClient } from "../core/api.client.js";


export async function getTelegramLink() {
    try {
        const response = await apiClient.post("/api/telegram/link");
        return response.data.data.url;
    } catch (error) {
        const message =
            error.response?.data?.message ||
            error.response?.data?.msg ||
            "Could not create the Telegram link. Please try again.";
        throw new Error(message);
    }
}