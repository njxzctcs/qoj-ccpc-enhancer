const notificationTitle = "QOJ 榜单提醒";
const activeNotifications = new Set();

export function sendDesktopNotification(message) {
    try {
        const NotificationApi = window.Notification;
        if (typeof NotificationApi !== "function" || NotificationApi.permission !== "granted") return false;
        const notification = new NotificationApi(notificationTitle, { body: message, requireInteraction: true });
        activeNotifications.add(notification);
        if (typeof notification.addEventListener === "function") {
            notification.addEventListener("close", () => activeNotifications.delete(notification), { once: true });
        }
        return true;
    } catch (error) {
        console.warn("[QOJ CCPC Enhancer] 无法发送桌面通知", error);
        return false;
    }
}

export async function authorizeAndTestDesktopNotification() {
    const NotificationApi = window.Notification;
    if (typeof NotificationApi !== "function") return "unsupported";

    try {
        let permission = NotificationApi.permission;
        if (permission === "default") {
            if (typeof NotificationApi.requestPermission !== "function") return "unsupported";
            permission = await NotificationApi.requestPermission();
        }
        if (permission !== "granted") return "denied";
        return sendDesktopNotification("桌面通知测试成功") ? "sent" : "failed";
    } catch (error) {
        console.warn("[QOJ CCPC Enhancer] 无法请求桌面通知权限", error);
        return "failed";
    }
}

