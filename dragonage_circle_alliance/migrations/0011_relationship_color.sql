ALTER TABLE relationships ADD COLUMN color TEXT CHECK(color IS NULL OR color IN ('#467c9b','#c45b8a','#bd444d'));
