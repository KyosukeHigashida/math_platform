// Used only by the static review build. Changes live in this tab's memory.
import { draftTitle } from "./model.js";
import { Storage } from "./storage.js";

export const sampleName = "review-sample.json";

export class ReviewStorage extends Storage {
  #files = new Map();
  #nextRevision = 1;
  #seed;

  constructor(getDocument, notify) {
    super(getDocument, notify);
    this.#seed = this.#loadFixture();
  }

  async #loadFixture() {
    const response = await fetch(new URL("./fixture.json", import.meta.url));
    if (!response.ok) throw new Error("検証用教材を読めませんでした");
    this.#files.set(sampleName, { document: await response.json(), revision: "sample" });
  }

  async request(url, options = {}) {
    await this.#seed;
    if (url === "/api/drafts") return {
      files: [...this.#files.keys()],
      entries: [...this.#files].map(([name, { document }]) => ({ name, title: draftTitle(document) })),
      directory: "レビュー用メモリ",
    };
    const [, encoded, backup] = url.match(/^\/api\/drafts\/([^/]+)(\/backup)?$/) || [];
    if (!encoded) throw new Error("操作を利用できません");
    const name = decodeURIComponent(encoded);
    const file = this.#files.get(name);
    const path = `レビュー用メモリ / ${name}`;
    if (options.method === "PUT") {
      const { document, revision } = JSON.parse(options.body);
      if (revision !== (file?.revision ?? null)) {
        throw Object.assign(new Error("レビュー用の同名原稿があります"), { status: 409 });
      }
      // Match the disk backend's single backup without retaining older revisions.
      const next = {
        document, revision: String(this.#nextRevision++),
        backup: file && { document: file.document, revision: file.revision },
      };
      this.#files.set(name, next);
      return { revision: next.revision, path };
    }
    const requested = backup ? file?.backup : file;
    if (!requested) throw new Error("レビュー用の原稿が見つかりません");
    return { document: structuredClone(requested.document), revision: requested.revision, path };
  }
}
