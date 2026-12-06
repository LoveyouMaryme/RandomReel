# RandomReel

Import intentional Instagram collections locally (Python 3.13+).

```sh
python -m src.main export.zip --list-collections
python -m src.main export.zip --collection "DO IT" --output inventory.json
python -m pip install pytest
python -m pytest
```

The importer accepts the current nested saved-posts and saved-collections JSON format or an export ZIP. Only selected collections enter the inventory. URLs are normalized and deduplicated; captions, creator usernames, hashtags and collection membership are retained. Saved-post timestamps are used when available, not collection timestamps. No video downloads or AI classification yet. Keep exports and inventory private; use the ignored data directory for arbitrary output filenames. Existing Git history may still contain previously committed data.
