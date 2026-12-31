import { expect, test } from "@playwright/test";
import { fixtures, wpCli } from "./wp";

test("Yoast keyphrases require edit access, including aliased fields", () => {
  const { blocksPostId, plainId } = fixtures();
  expect(wpCli([
    "eval-file", "wp-content/plugins/soames-wordpress-plugin/tests/fixtures/yoast.php",
    String(blocksPostId), String(plainId),
  ])).toContain("Yoast permissions verified");
});
