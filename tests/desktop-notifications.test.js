import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { authorizeAndTestDesktopNotification, sendDesktopNotification } from "../src/ui/desktop-notifications.js";

function mockNotification(permission) {
    const sent = [];
    let requests = 0;
    class FakeNotification {
        static permission = permission;
        static async requestPermission() {
            requests++;
            FakeNotification.permission = "granted";
            return "granted";
        }
        constructor(title, options) {
            sent.push({ title, body: options.body, requireInteraction: options.requireInteraction });
        }
    }
    globalThis.window = { Notification: FakeNotification };
    globalThis.document = { hidden: true, hasFocus: () => false };
    return { sent, get requests() { return requests; } };
}

afterEach(() => {
    delete globalThis.window;
    delete globalThis.document;
});

test("authorized unlock messages request a persistent desktop notification", () => {
    const mock = mockNotification("granted");
    assert.equal(sendDesktopNotification("A题已解开"), true);
    assert.deepEqual(mock.sent, [{ title: "QOJ 榜单提醒", body: "A题已解开", requireInteraction: true }]);
    assert.equal(mock.requests, 0);
});

test("notifications are sent whether or not the page is focused", () => {
    const mock = mockNotification("granted");
    globalThis.document = { hidden: false, hasFocus: () => true };
    assert.equal(sendDesktopNotification("A题已解开"), true);
    globalThis.document = { hidden: false, hasFocus: () => false };
    assert.equal(sendDesktopNotification("榜单已解锁"), true);
    assert.deepEqual(mock.sent, [
        { title: "QOJ 榜单提醒", body: "A题已解开", requireInteraction: true },
        { title: "QOJ 榜单提醒", body: "榜单已解锁", requireInteraction: true },
    ]);
});

test("permission is requested only by the user-invoked test", async () => {
    const mock = mockNotification("default");
    assert.equal(sendDesktopNotification("A题已解开"), false);
    assert.equal(mock.requests, 0);
    assert.equal(await authorizeAndTestDesktopNotification(), "sent");
    assert.equal(mock.requests, 1);
    assert.deepEqual(mock.sent, [{ title: "QOJ 榜单提醒", body: "桌面通知测试成功", requireInteraction: true }]);
});

test("denied or unsupported desktop notifications leave the page usable", async () => {
    const mock = mockNotification("denied");
    assert.equal(await authorizeAndTestDesktopNotification(), "denied");
    assert.equal(sendDesktopNotification("A题已解开"), false);
    assert.equal(mock.requests, 0);
    globalThis.window = {};
    assert.equal(await authorizeAndTestDesktopNotification(), "unsupported");
    assert.equal(sendDesktopNotification("A题已解开"), false);
});

