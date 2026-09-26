import { chromium } from "playwright";
import lighthouse from "lighthouse";
import { mkdir, writeFile } from "node:fs/promises";

const browser = await chromium.launch({
  headless: true,
  args: ["--remote-debugging-port=9223"],
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : {}),
});
try {
  const result = await lighthouse(
    process.env.TEST_BASE_URL || "http://127.0.0.1:3000",
    {
      port: 9223,
      output: ["json", "html"],
      logLevel: "error",
    },
  );
  if (!result) throw new Error("Lighthouse did not return a report");
  await mkdir("test-results", { recursive: true });
  await writeFile("test-results/lighthouse.report.json", result.report[0]);
  await writeFile("test-results/lighthouse.report.html", result.report[1]);
  console.log(
    Object.fromEntries(
      Object.entries(result.lhr.categories).map(([name, category]) => [
        name,
        category.score,
      ]),
    ),
  );
  if ((result.lhr.categories.performance.score ?? 0) < 0.9)
    process.exitCode = 1;
} finally {
  await browser.close();
}
