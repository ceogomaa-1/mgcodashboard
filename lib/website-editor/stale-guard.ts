import { validateDocument, type EditorDocument } from "./schema";

const { JSDOM } = require("jsdom") as { JSDOM: new (html: string) => { window: { document: Document; close(): void } } };

export type StaleIssue = { page: string; selector: string };

// A source-code deployment can move DOM elements without changing the editor's
// content file. Check saved selectors against the current public HTML before
// rebasing a draft across that deployment.
export async function staleDraftIssues(websiteUrl: string, input: EditorDocument): Promise<StaleIssue[]> {
  const document = validateDocument(input);
  const byPage = new Map<string, typeof document.patches>();
  for (const patch of document.patches) byPage.set(patch.page, [...(byPage.get(patch.page) || []), patch]);
  const pages = [...byPage];
  const issues: StaleIssue[] = [];
  let next = 0;
  async function worker() {
    while (next < pages.length) {
      const [page, patches] = pages[next++];
      let dom: InstanceType<typeof JSDOM> | undefined;
      try {
        const response = await fetch(new URL(page, websiteUrl), { cache: "no-store", signal: AbortSignal.timeout(12000) });
        if (!response.ok) throw new Error("Page unavailable");
        dom = new JSDOM(await response.text());
        for (const patch of patches) {
          const element = dom.window.document.querySelector(patch.selector);
          const ownText = element && [...element.childNodes].filter(node => node.nodeType === 3).map(node => node.textContent).join("").trim().slice(0, 2000);
          if (!element || element.tagName.toLowerCase() !== patch.tag || ownText !== patch.originalText) {
            issues.push({ page, selector: patch.selector });
          }
        }
      } catch {
        issues.push(...patches.map(patch => ({ page, selector: patch.selector })));
      } finally {
        dom?.window.close();
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, pages.length) }, worker));
  return issues;
}
