from contextlib import closing
from src.domain.Taxonomy import LabelKind, LabelStatus, normalize_label


class SQLiteTaxonomy:
    def __init__(self, inventory):
        self.inventory = inventory
        with closing(inventory.connect()) as db, db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS taxonomy_labels (
                    id INTEGER PRIMARY KEY,
                    kind TEXT NOT NULL,
                    name TEXT NOT NULL,
                    normalized TEXT NOT NULL,
                    parent_id INTEGER REFERENCES taxonomy_labels(id),
                    status TEXT NOT NULL DEFAULT 'provisional',
                    merged_into INTEGER REFERENCES taxonomy_labels(id)
                );
                CREATE UNIQUE INDEX IF NOT EXISTS taxonomy_identity
                ON taxonomy_labels(kind, normalized, COALESCE(parent_id, 0));
            """)

    def propose(self, kind: LabelKind, name: str, parent_id=None):
        kind = LabelKind(kind)
        key = normalize_label(name)
        with closing(self.inventory.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            if kind == LabelKind.SUBCATEGORY:
                parent = db.execute("SELECT kind,status FROM taxonomy_labels WHERE id=?", (parent_id,)).fetchone()
                if parent is None or parent[0] != LabelKind.CATEGORY or parent[1] not in ("approved", "provisional"):
                    raise ValueError("Subcategory requires an active category")
            elif parent_id is not None:
                raise ValueError("Only subcategories have parents")
            db.execute("INSERT OR IGNORE INTO taxonomy_labels(kind,name,normalized,parent_id) VALUES (?,?,?,?)",
                       (kind, name.strip(), key, parent_id))
            row = db.execute("SELECT id,status FROM taxonomy_labels WHERE kind=? AND normalized=? AND parent_id IS ?",
                             (kind, key, parent_id)).fetchone()
            if row[1] == LabelStatus.REJECTED:
                raise ValueError("Label was rejected")
            return self._resolve(db, row[0])

    def _resolve(self, db, label_id):
        seen = set()
        while label_id not in seen:
            seen.add(label_id)
            row = db.execute("SELECT status,merged_into FROM taxonomy_labels WHERE id=?", (label_id,)).fetchone()
            if row is None or row[0] == LabelStatus.REJECTED:
                raise ValueError("Unknown or rejected label")
            if row[0] != LabelStatus.MERGED:
                return label_id
            label_id = row[1]
        raise ValueError("Taxonomy merge cycle")

    def resolve(self, label_id):
        with closing(self.inventory.connect()) as db:
            return self._resolve(db, label_id)

    def set_status(self, label_id, status):
        status = LabelStatus(status)
        if status not in (LabelStatus.APPROVED, LabelStatus.REJECTED):
            raise ValueError("Use merge for merged labels")
        with closing(self.inventory.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            if status == LabelStatus.REJECTED and db.execute(
                "SELECT 1 FROM taxonomy_labels WHERE parent_id=? AND status IN ('approved','provisional')", (label_id,)
            ).fetchone():
                raise ValueError("Resolve active subcategories first")
            if db.execute("UPDATE taxonomy_labels SET status=? WHERE id=? AND status='provisional'",
                          (status, label_id)).rowcount != 1:
                raise ValueError("Only provisional labels may be approved or rejected")

    def merge(self, source_id, target_id):
        with closing(self.inventory.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            target_id = self._resolve(db, target_id)
            source = db.execute("SELECT kind,parent_id,status FROM taxonomy_labels WHERE id=?", (source_id,)).fetchone()
            target = db.execute("SELECT kind,parent_id,status FROM taxonomy_labels WHERE id=?", (target_id,)).fetchone()
            if (source is None or source_id == target_id or source[:2] != target[:2]
                    or source[2] not in ("approved", "provisional")):
                raise ValueError("Merge requires distinct active labels of the same kind and parent")
            if db.execute("SELECT 1 FROM taxonomy_labels WHERE parent_id=? AND status IN ('approved','provisional')", (source_id,)).fetchone():
                raise ValueError("Resolve active subcategories before merging their category")
            db.execute("UPDATE taxonomy_labels SET status='merged',merged_into=? WHERE id=?", (target_id, source_id))

    def list_labels(self):
        with closing(self.inventory.connect()) as db:
            db.row_factory = __import__("sqlite3").Row
            return [dict(row) for row in db.execute("SELECT * FROM taxonomy_labels ORDER BY kind,normalized")]
