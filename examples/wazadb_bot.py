"""Python 3.9+. Keep one WazaDB instance alive in the bot process."""
import hashlib
import json
import sys
import time
import unicodedata
from threading import RLock
from urllib.request import urlopen

BASE = "https://raw.githubusercontent.com/jameslyu916-source/WotaWazaDB/main/docs/api/v1/"
ROLES = {"honke": "本家", "creator": "作成者", "performer": "演示者"}


class WazaDB:
    def __init__(self, base=BASE, interval=24 * 60 * 60):
        self.base = base.rstrip("/") + "/"
        self.interval = interval
        self.checked_until = 0
        self.version = None
        self.cache = {}
        self.lock = RLock()

    def _get(self, path, digest=None):
        with urlopen(self.base + path, timeout=10) as response:
            data = response.read()
        if digest and hashlib.sha256(data).hexdigest() != digest:
            raise ValueError("WazaDB 正在更新，请稍后重试")
        return json.loads(data)

    def _refresh(self):
        if time.monotonic() < self.checked_until:
            return
        meta = self._get("version.json")
        if meta["schemaVersion"] != 1:
            raise ValueError("WazaDB 接口版本不兼容")
        if meta["version"] != self.version:
            idx = self._get(meta["index"], meta["version"])
            self.skills = {s["id"]: s for s in idx["skills"]}
            self.people = idx["people"]
            pairs = iter(idx["hanPairs"])
            self.han = str.maketrans(dict(zip(pairs, pairs)))
            self.cache = {i: v for i, v in self.cache.items()
                          if i in self.skills and self.skills[i]["revision"] == v[0]}
            self.version = meta["version"]
        self.checked_until = time.monotonic() + self.interval

    def _key(self, text):
        return unicodedata.normalize("NFKC", text or "").strip().lower().translate(self.han)

    def search_skill(self, name):
        with self.lock:
            self._refresh()
            query = self._key(name)
            return [s for s in self.skills.values() if query and any(
                query == self._key(n) for n in [s["id"], s["name"], s["reading"], *s["aliases"]])]

    def search_person(self, name):
        with self.lock:
            self._refresh()
            query = self._key(name)
            return list(dict.fromkeys((hit["id"], self.skills[hit["id"]]["name"], hit["role"])
                        for alias, hits in self.people.items() if query and self._key(alias) == query
                        for hit in hits))

    def get_skill(self, skill_id):
        with self.lock:
            self._refresh()
            revision = self.skills[skill_id]["revision"]
            if skill_id not in self.cache:
                self.cache[skill_id] = revision, self._get("entries/" + skill_id + ".json", revision)
            return self.cache[skill_id][1]

    def reply(self, command, query):
        if command == "查人":
            return "\n".join(f"{name}（{ROLES[role]}，{i}）"
                             for i, name, role in self.search_person(query)) or "未找到相关技"
        if command != "查技":
            return "用法：查技 技名 / 查人 人名"
        hits = self.search_skill(query)
        if len(hits) != 1:
            return "\n".join(f"{s['name']}（查技 {s['id']}）" for s in hits) or "未找到这个技"
        s = self.get_skill(hits[0]["id"])
        lines = [s["name"], "本家：" + ("、".join(s["honke"]) or "待考")]
        for label, values in [("别名", s["aliases"]), ("作成者", s["creators"])]:
            if values:
                lines.append(label + "：" + "、".join(values))
        for v in s["videos"]:
            seconds = v["startSeconds"]
            parts = [v["performer"], v["locator"]]
            if seconds is not None:
                minutes, rest = divmod(int(seconds), 60)
                parts.insert(0, f"{minutes}:{rest:02}")
            lines.append("演示 " + " ".join(p for p in [*parts, v["url"]] if p))
        return "\n".join(lines)


if __name__ == "__main__":
    print(WazaDB().reply(sys.argv[1], " ".join(sys.argv[2:])))
