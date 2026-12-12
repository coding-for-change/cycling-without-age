import { clearOfflineCaches } from "@/lib/offline-caches";
import { finishSignIn } from "./finish-sign-in";

jest.mock("@/lib/offline-caches", () => ({
  clearOfflineCaches: jest.fn(),
}));

const clearCaches = clearOfflineCaches as jest.Mock;
const replace = jest.fn();

const settled = (promise: Promise<unknown>) =>
  Promise.race([
    promise.then(() => true),
    new Promise((resolve) => setTimeout(() => resolve(false), 0)),
  ]);

beforeAll(() => {
  Object.defineProperty(globalThis, "window", {
    value: { location: { replace } },
    configurable: true,
  });
});

afterAll(() => {
  Reflect.deleteProperty(globalThis, "window");
});

beforeEach(() => {
  jest.clearAllMocks();
  clearCaches.mockResolvedValue(undefined);
});

it("loads onboarding as a new document, leaving no page cached for the guest", async () => {
  await settled(finishSignIn());

  expect(replace).toHaveBeenCalledWith("/onboarding");
});

it("clears the offline caches before leaving", async () => {
  const order: string[] = [];
  clearCaches.mockImplementation(async () => void order.push("clear"));
  replace.mockImplementation(() => void order.push("replace"));

  await settled(finishSignIn());

  expect(order).toEqual(["clear", "replace"]);
});

it("still enters the app when the offline caches cannot be cleared", async () => {
  clearCaches.mockRejectedValue(new Error("no Cache Storage"));

  await settled(finishSignIn());

  expect(replace).toHaveBeenCalledWith("/onboarding");
});

it("stays pending until the new page takes over", async () => {
  expect(await settled(finishSignIn())).toBe(false);
});
