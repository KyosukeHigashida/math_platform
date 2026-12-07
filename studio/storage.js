// File is authoritative; revisions prevent stale tabs and external edits overwriting it.
export class Storage {
  constructor(getDocument, notify) {
    this.getDocument = getDocument;
    this.notify = notify;
    this.name = null;
    this.revision = null;
    this.generation = 0;
    this.saved = 0;
    this.busy = null;
    this.timer = null;
    this.composing = false;
    this.conflict = false;
    this.path = "保存先未選択";
  }
  get dirty() {
    return this.generation !== this.saved;
  }
  emit(state, detail = "") {
    this.notify(state, detail, this.path);
  }
  edited() {
    this.generation++;
    this.emit("未保存");
    clearTimeout(this.timer);
    this.timer = null;
    if (!this.composing) this.scheduleSave();
  }
  scheduleSave() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.save(), 800);
  }
  async request(url, options = {}) {
    const response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
      ...options,
    });
    const body = await response.json();
    if (!response.ok) {
      const error = new Error(body.error || "通信失敗");
      error.status = response.status;
      error.revision = body.revision;
      throw error;
    }
    return body;
  }
  async list() {
    return this.request("/api/drafts");
  }
  async load(name) {
    return this.request("/api/drafts/" + encodeURIComponent(name));
  }
  adopt(name, revision, path) {
    this.name = name;
    this.revision = revision;
    this.path = path;
    this.generation = 0;
    this.saved = 0;
    this.conflict = false;
    this.emit("保存済み");
  }
  async save() {
    clearTimeout(this.timer);
    this.timer = null;
    if (this.busy) return this.busy;
    if (this.composing) {
      this.emit("未保存", "日本語入力の確定を待っています");
      return;
    }
    if (this.conflict) {
      this.emit("競合", "別名保存またはディスク版を開いて解決してください");
      return;
    }
    if (!this.name) {
      this.emit("未保存", "新規作成または原稿を開いて保存先を選んでください");
      return;
    }
    if (!this.dirty) return;
    this.busy = (async () => {
      try {
        while (this.dirty && !this.composing) {
          const generation = this.generation,
            doc = structuredClone(this.getDocument());
          this.emit("保存中");
          const body = await this.request(
            "/api/drafts/" + encodeURIComponent(this.name),
            {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ revision: this.revision, document: doc }),
            },
          );
          this.revision = body.revision;
          this.path = body.path;
          this.saved = generation;
          if (!this.dirty && !this.composing)
            this.emit("保存済み", new Date().toLocaleTimeString());
          else if (this.composing)
            this.emit("未保存", "日本語入力の確定を待っています");
        }
      } catch (error) {
        this.conflict = error.status === 409;
        this.emit(this.conflict ? "競合" : "保存失敗", error.message);
      } finally {
        this.busy = null;
      }
    })();
    return this.busy;
  }
  async saveAs(name) {
    if (this.busy) await this.busy;
    clearTimeout(this.timer);
    if (this.composing) {
      this.emit("未保存", "日本語入力を確定してください");
      return false;
    }
    const generation = this.generation,
      doc = structuredClone(this.getDocument());
    this.emit("保存中", "別名保存");
    this.busy = (async () => {
      try {
        const body = await this.request(
          "/api/drafts/" + encodeURIComponent(name),
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ revision: null, document: doc }),
          },
        );
        this.name = name;
        this.revision = body.revision;
        this.path = body.path;
        this.conflict = false;
        this.saved = generation;
        this.emit(this.dirty ? "未保存" : "保存済み");
        return true;
      } catch (error) {
        this.emit("保存失敗", error.message);
        return false;
      } finally {
        this.busy = null;
      }
    })();
    const ok = await this.busy;
    if (ok && this.dirty) this.scheduleSave();
    return ok;
  }

  async backup(name) {
    return this.request("/api/drafts/" + encodeURIComponent(name) + "/backup");
  }
}
