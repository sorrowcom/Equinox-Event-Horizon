import { test, expect, type Page } from "@playwright/test";
import { skipIntro, pressUntil } from "./helpers";

test.beforeEach(async ({ page }) => skipIntro(page));

const board = (page: Page) => page.getByRole("complementary", { name: "Widgets" });
const cards = (page: Page) => board(page).getByRole("listitem", { name: / widget$/ });

test("widgets: open, add, reorder, remove with undo; to-do, notes and calendar keep their data", async ({ page }) => {
	await page.route("**/api/weather?**", (r) => r.fulfill({ json: { place: "Lisbon, Portugal", current: { temp: 18, code: 1, wind: 5, day: true }, daily: [{ date: "2026-12-17", code: 1, max: 19, min: 12 }], source: "Open-Meteo" } }));
	await page.goto("/");
	await page.getByRole("button", { name: "Widgets" }).click();
	await expect(cards(page)).toHaveCount(4);
	await expect(cards(page).first()).toHaveAccessibleName("Clock widget");
	// Weather asks for a place, never for location.
	await board(page).getByLabel("Which town or city?").fill("Lisbon");
	await board(page).getByRole("button", { name: "Show" }).click();
	await expect(board(page).getByText("Lisbon, Portugal")).toBeVisible();
	await expect(board(page).getByText("Partly cloudy")).toBeVisible();
	// To-do: add two, finish one, clear finished, undo.
	await board(page).getByLabel("New task").fill("Sharpen the blade");
	await page.keyboard.press("Enter");
	await board(page).getByLabel("New task").fill("Water the roses");
	await page.keyboard.press("Enter");
	await board(page).getByRole("checkbox", { name: "Sharpen the blade" }).check();
	await board(page).getByRole("button", { name: "Clear 1 finished" }).click();
	await expect(board(page).getByText("Sharpen the blade")).toHaveCount(0);
	await page.getByRole("button", { name: "Undo" }).click();
	await expect(board(page).getByText("Sharpen the blade")).toBeVisible();
	await board(page).getByLabel("Notes", { exact: true }).fill("Petals fall at dawn");
	// Reorder with the keyboard-reachable arrows.
	await board(page).getByRole("button", { name: "Move Clock down" }).click();
	await expect(cards(page).first()).toHaveAccessibleName("Weather widget");
	// Add the calendar and an event today.
	await board(page).getByRole("button", { name: "Add a widget" }).click();
	await board(page).getByRole("button", { name: "Calendar" }).click();
	await board(page).getByLabel("New event").fill("Tea ceremony");
	await page.keyboard.press("Enter");
	await expect(board(page).getByRole("button", { name: /has events/ })).toHaveCount(1);
	// Remove a widget, then undo.
	await board(page).getByRole("button", { name: "Remove Notes" }).click();
	await expect(cards(page)).toHaveCount(4);
	await page.getByRole("button", { name: "Undo" }).click();
	await expect(cards(page)).toHaveCount(5);
	// Everything survives a reload.
	await page.reload();
	await expect(cards(page)).toHaveCount(5);
	await expect(board(page).getByLabel("Notes", { exact: true })).toHaveValue("Petals fall at dawn");
	await expect(board(page).getByText("Water the roses")).toBeVisible();
	await expect(board(page).getByText("Tea ceremony")).toBeVisible();
});

test("timer rings when it ends, even after leaving the home page", async ({ page }) => {
	await page.clock.install();
	await page.goto("/");
	await page.getByRole("button", { name: "Widgets" }).click();
	await board(page).getByRole("button", { name: "Add a widget" }).click();
	await board(page).getByRole("button", { name: "Timer" }).click();
	await board(page).getByRole("button", { name: "1 min" }).click();
	await board(page).getByLabel("Timer label").fill("Tea");
	await board(page).getByRole("button", { name: "Start" }).click();
	await page.clock.runFor(30_000);
	await expect(board(page).getByText("0:30")).toBeVisible();
	await pressUntil(page, "Alt+t", page.getByRole("tablist", { name: "Tabs" }).getByRole("tab").nth(1));
	await page.clock.runFor(31_000);
	await expect(page.getByText("Timer finished: Tea")).toBeVisible();
});

test("tools: calculator, unit converter and an honest translator", async ({ page }) => {
	await page.goto("/");
	await page.keyboard.press("Control+k");
	await page.keyboard.type("Open tools");
	await page.keyboard.press("Enter");
	const tools = page.getByRole("dialog", { name: "Tools" });
	await expect(tools).toBeVisible();
	const calc = tools.getByLabel("Calculation");
	for (const [q, a] of [["12 × (3 + 4)", "= 84"], ["0.1 + 0.2", "= 0.3"], ["sqrt(16) + 2^3", "= 12"], ["50% × 30", "= 15"], ["2 - -3", "= 5"]]) {
		await calc.fill(q);
		await expect(tools.getByLabel("Result")).toHaveText(a);
	}
	await calc.fill("1 / 0");
	await expect(tools.getByLabel("Result")).toHaveText("Can't divide by zero");
	await calc.fill("(2 + 3");
	await expect(tools.getByLabel("Result")).toHaveText("A bracket isn't closed");
	await tools.getByRole("radio", { name: "Converter" }).click();
	await tools.getByLabel("From", { exact: true }).selectOption("mi");
	await tools.getByLabel("To", { exact: true }).selectOption("km");
	await expect(tools.getByLabel("Converted amount")).toHaveText("1.609344");
	await tools.getByLabel("What to convert").selectOption("temp");
	await tools.getByLabel("Amount", { exact: true }).fill("100");
	await expect(tools.getByLabel("Converted amount")).toHaveText("212");
	await tools.getByRole("radio", { name: "Translator" }).click();
	// Whichever engine this browser has, the panel says where the text goes before anything is sent.
	await expect(tools.getByText(/^(Translated on this device by your browser\. Your text isn't sent anywhere\.|Opens Google Translate in a new tab with your text\. Google receives the text\.)$/)).toBeVisible();
	await expect(tools.getByRole("button", { name: /^(Translate|Open translation)$/ })).toBeDisabled();
});
