import { expect, test, type Page } from "@playwright/test";
import { fixtures, login, wpEval, WP_BASE } from "./wp";

const list = WP_BASE + "/wp-admin/edit.php?post_type=docs";
const row = (id: number) => "#post-" + id;
const grip = (id: number) => row(id) + " .soames-grip";
const number = (id: number) => row(id) + " .soames-position";

async function drag(page: Page, from: number, to: number) {
  const handle = page.locator(grip(from));
  await expect(handle).toBeVisible();
  const a = (await handle.boundingBox())!;

  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  // Starting a parent drag folds its children, shifting the destination.
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + 5);
  const b = (await page.locator(row(to)).boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, b.y + b.height * 0.75, { steps: 12 });
}

test.beforeEach(async ({ page }) => { await login(page); });

test("drag previews sibling positions, cancels and saves once across reload", async ({ page }) => {
  const { docsChildren: c, docsParentId } = fixtures();
  let saves = 0;
  page.on("request", req => { if (req.postData()?.includes("action=soames_reorder_docs")) saves++; });
  try {
    await page.goto(list);
    await drag(page, c.zulu, c.mike);
    await expect(page.locator(number(c.zulu))).toHaveText("2");
    await expect(page.locator(number(c.alpha))).toHaveText("0");
    await expect(page.locator(number(c.mike))).toHaveText("1");
    await expect(page.locator(number(docsParentId))).toHaveText("0");
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(page.locator(number(c.zulu))).toHaveText("1");
    expect(saves).toBe(0);
    await drag(page, c.zulu, c.mike);
    await page.mouse.up();
    await expect(page.getByText(/Order saved/)).toBeVisible();
    expect(saves).toBe(1);
    await expect(page.locator(row(c.alpha) + " .hidden .menu_order")).toHaveText("0");
    await page.reload();
    await expect(page.locator(number(c.zulu))).toHaveText("2");
    await expect(page.locator(number(c.alpha))).toHaveText("0");
    await expect(page.locator(row(c.zulu) + " .soames-order")).toHaveAttribute("data-parent", String(docsParentId));
  } finally {
    wpEval(`foreach ( [ ${c.zulu}, ${c.alpha}, ${c.mike} ] as $i => $id ) {
      wp_update_post( [ 'ID' => $id, 'menu_order' => $i + 1 ] );
    }`);
  }
});

test("moving a parent keeps its children and leaves the other group intact", async ({ page }) => {
  const { docsChildren: c, docsParentId } = fixtures();
  const [parent, child] = JSON.parse(wpEval(`
    $p = wp_insert_post(['post_type'=>'docs','post_status'=>'publish','post_title'=>'Second group','menu_order'=>9]);
    $c = wp_insert_post(['post_type'=>'docs','post_status'=>'publish','post_title'=>'Second child','post_parent'=>$p,'menu_order'=>7]);
    echo wp_json_encode([$p,$c]);`));
  try {
    await page.goto(list);
    await page.locator(grip(parent)).press("ArrowUp");
    await expect(page.getByText(/Order saved/)).toBeVisible();
    await expect(page.locator(grip(parent))).toBeFocused();
    for (const reload of [false, true]) {
      if (reload) await page.reload();
      await expect(page.locator(number(parent))).toHaveText("0");
      await expect(page.locator(number(child))).toHaveText("7");
      await expect(page.locator(number(c.zulu))).toHaveText("1");
      await expect(page.locator(row(parent) + " + " + row(child))).toHaveCount(1);
      await expect(page.locator(row(docsParentId) + " + " + row(c.zulu))).toHaveCount(1);
    }
    await drag(page, parent, docsParentId);
    await page.mouse.up();
    await expect(page.getByText(/Order saved/)).toBeVisible();
    await expect(page.locator(row(parent) + " + " + row(child))).toHaveCount(1);
    await expect(page.locator(number(parent))).toHaveText("1");
  } finally {
    wpEval(`wp_delete_post(${child},true); wp_delete_post(${parent},true);
      wp_update_post(['ID'=>${docsParentId},'menu_order'=>0]);`);
  }
});

test("restrict drag to the complete default list", async ({ page }) => {
  for (const params of ["&s=Child", "&orderby=title&order=asc", "&post_status=publish"]) {
    await page.goto(list + params);
    await expect(page.getByText(/clear filters and sorting/)).toBeVisible();
    await expect(page.locator(".soames-grip")).toHaveCount(0);
  }
  const old = wpEval("echo get_user_option('edit_docs_per_page',1);");
  try {
    wpEval("update_user_option(1,'edit_docs_per_page',2);");
    await page.goto(list);
    await expect(page.locator("#the-list tr.iedit")).toHaveCount(2);
    await expect(page.getByText(/clear filters and sorting/)).toBeVisible();
    await expect(page.locator(".soames-grip")).toHaveCount(0);
  } finally {
    wpEval(old ? `update_user_option(1,'edit_docs_per_page',${Number(old)});` : "delete_user_option(1,'edit_docs_per_page');");
  }
});

test("failed save rolls back and prevents another write until reload", async ({ page }) => {
  const { docsChildren: c } = fixtures();
  await page.goto(list);
  await page.route("**/admin-ajax.php", route => route.request().postData()?.includes("action=soames_reorder_docs")
    ? route.fulfill({ json: { success: false } }) : route.continue());
  await page.locator(grip(c.zulu)).press("ArrowDown");
  await expect(page.getByRole("alert").filter({ hasText: "Could not confirm" })).toBeVisible();
  await expect(page.locator(number(c.zulu))).toHaveText("1");
  await expect(page.locator(".soames-grip")).toHaveCount(0);
});

test("server rejects partial and mixed-parent requests", async ({ page }) => {
  const { docsChildren: c, docsParentId } = fixtures();
  await page.goto(list);
  for (const order of [[c.mike, c.zulu], [c.mike, c.zulu, docsParentId]]) {
    const status = await page.evaluate(async ({order, parent}) => {
      const { ajaxUrl, nonce } = (window as any).SoamesDocsOrder;
      const body = new URLSearchParams({action: "soames_reorder_docs", nonce, parent: String(parent)});
      order.forEach(id => body.append("order[]", String(id)));
      return (await fetch(ajaxUrl, {method: "POST", body})).status;
    }, {order, parent: docsParentId});
    expect(status).toBe(409);
  }
});
