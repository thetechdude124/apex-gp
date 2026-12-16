CREATE TABLE times (
  board TEXT NOT NULL,
  driver TEXT NOT NULL,
  name TEXT NOT NULL,
  vehicle TEXT NOT NULL,
  downforce TEXT NOT NULL,
  ms INTEGER NOT NULL,
  posted INTEGER NOT NULL,
  fingerprint TEXT NOT NULL UNIQUE,
  ghost TEXT,
  PRIMARY KEY (board, driver)
);
--> statement-breakpoint
CREATE INDEX ranking ON times(board, ms, posted, driver);
--> statement-breakpoint
CREATE INDEX records ON times(board) WHERE ghost IS NOT NULL;
--> statement-breakpoint
CREATE TABLE starts (
  ticket TEXT PRIMARY KEY,
  board TEXT NOT NULL,
  driver TEXT NOT NULL,
  network TEXT,
  started INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX starts_age ON starts(started);
--> statement-breakpoint
CREATE INDEX starts_driver ON starts(driver, started);
--> statement-breakpoint
CREATE INDEX starts_network ON starts(network, started);
