//#region BACKBONE JS
import express from "express";
import cors from "cors";
import maxmind from "maxmind";
import rateLimit from "express-rate-limit";
import sqlite3 from "sqlite3";
import winston from "winston";
import path from "path";

const app = express();
const PORT = process.env.PORT;

app.use(cors({origin: "https://mysteriesofbudapest.com"}));
app.use(express.json());

//Protection against server getting overloaded by to many requests 
const limiter = rateLimit({
  windowMs: 10 * 1000, // 10 seconds
  max: 10,             // max 10 requests per IP
  message: "Too many requests, slow down"
});
app.use(limiter);

//#endregion BACKBONE JS
//#region DB INIT JS
const sqlite = sqlite3.verbose();
const db = new sqlite.Database("/data/players.db");

db.run(`
  CREATE TABLE IF NOT EXISTS players (
    playerId TEXT PRIMARY KEY,
    step INTEGER,
    timestamp INTEGER,
    country TEXT
  )
`);

db.run(`
  CREATE TABLE IF NOT EXISTS stats (
    id INTEGER PRIMARY KEY,
    visitors INTEGER
  )
`);

db.run(`
  INSERT OR IGNORE INTO stats (id, visitors)
  VALUES (1, 0)
`);

//#endregion DB INIT JS

//#region GENERAL JS


// Create a daily rotating log file using winston-daily-rotate-file
import DailyRotateFile from "winston-daily-rotate-file";

//write consol log to logfile
const transport = new DailyRotateFile({
  filename: '/data/backend-%DATE%.log',
  datePattern: 'YYYY-MM-DD',
  zippedArchive: false,
  maxFiles: '365d', // keep 14 days
  prepend: true,
  createSymlink: true,
  symlinkName: 'current.log'
});

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.printf(info => `${info.message}`), // keep colors in message
  transports: [
    new winston.transports.Console(),
    transport
  ]
});

// Better logging functionality
const colors = {
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  cyan: "\x1b[36m",
  gray: "\x1b[90m",
  white: "\x1b[37m", 
  reset: "\x1b[0m",
  magenta: "\x1b[35m"
};
function log(sysOrGame, type, paint, playerNr, message, ...args) {

  let color = colors.white;
  const time = new Date().toLocaleTimeString('en-GB', { 
    hour12: false, 
    timeZone: 'Europe/Budapest'
  });

  if (sysOrGame === "SYSTEM"){
    const tagMain = "[SYSTEM]".padEnd(8);
    const tagSub = `[${type}]`.padEnd(20);


    if (paint === "green") color = colors.green;
    if (paint === "white") color = colors.white;
    if (paint === "yellow") color = colors.yellow;
    if (paint === "red") color = colors.red;
    if (paint === "gray") color = colors.gray;
    if (paint === "magenta") color = colors.magenta;
    if (paint === "cyan") color = colors.cyan;

    //console.log(color + `${time} ${tagMain}${tagSub}` + message, ...args, colors.reset);
    logger.info(color + `${time} ${tagMain}${tagSub}` + message, ...args, colors.reset); //write to logfile

  } else if(sysOrGame === "GAME"){
      const tagMain = "[GAME]".padEnd(8);
      const tagSub = `[${type}]`.padEnd(20);
      const player = `player=${playerNr}`.padEnd(16);


      if (paint === "green") color = colors.green;
      if (paint === "white") color = colors.white;
      if (paint === "yellow") color = colors.yellow;
      if (paint === "red") color = colors.red;
      if (paint === "gray") color = colors.gray;
      if (paint === "cyan") color = colors.cyan;

      //console.log(color + `${time} ${tagMain}${tagSub}${player}` + message, ...args, colors.reset);
      logger.info(color + `${time} ${tagMain}${tagSub}${player}` + message, ...args, colors.reset); //write to logfile
  }

}

 
const asnLookup = await maxmind.open("./GeoLite2-ASN.mmdb");

app.get("/ping", (req, res) => {

  const asnresult = asnLookup.get(req.headers['cf-connecting-ip'] || req.ip);

  const info = {
    ip: req.headers['cf-connecting-ip'] || req.ip,
    country: req.headers['cf-ipcountry'],
    asn: asnresult,
    referer: req.headers['referer'],
    method: req.method,
    path: req.path,
    headers: req.headers
  };

  log("SYSTEM", "PING", "magenta", 0, JSON.stringify(info, null)); //add extra parameter 2 to format nicely
  res.sendStatus(200);
});

app.post("/visit", (req, res) => {
  db.run(
    "UPDATE stats SET visitors = visitors + 1 WHERE id = 1",
    function (err) {
      if (err) {
        log("SYSTEM", "NEW VISITOR", "red", 0, `DB error: ${err.message}`);
        return res.sendStatus(500);
      }
      
    db.get("SELECT visitors FROM stats WHERE id = 1", (err, row) => {
      if (err) {
        log("SYSTEM", "NEW VISIOR", "red", 0, `DB error: Failed to get visitor count: ${err.message}`);
        return;
      }

      if (!row) {
        log("SYSTEM", "NEW VISIOR", "red", 0, "DB warning: Visitor row not found, defaulting to 0");
        return;
      }

      const asnresult = asnLookup.get(req.headers['cf-connecting-ip'] || req.ip);

      const info = {
        total_visitors: row.visitors,
        action: req.headers["typeofaction"],
        ip: req.headers['cf-connecting-ip'] || req.ip,
        country: req.headers['cf-ipcountry'],
        asn: asnresult,
        referer: req.headers['referer'],
        method: req.method,
        path: req.path,
        headers: req.headers
      };
      log("SYSTEM", "NEW VISITOR", "green", 0, JSON.stringify(info, null)); //add extra parameter 2 to format nicely
    });

      res.sendStatus(200);
    }
  );
});
// -------------------- CLEANUP OLD PLAYERS --------------------

// Function to remove players whose timestamp is older than 30 days
function removeOldPlayersFromDB() {
  // Calculate the cutoff timestamp (30 days ago in seconds)
  const THIRTY_DAYS_IN_SECONDS = 30 * 24 * 60 * 60;
  const cutoff = Math.floor(Date.now() / 1000) - THIRTY_DAYS_IN_SECONDS;

  log("SYSTEM", "CLEANUP", "magenta", 0,`Checking for players older than ${cutoff} (30 days ago)`);

  // First, get all players older than cutoff to log them
  db.all(
    "SELECT playerId, timestamp FROM players WHERE timestamp < ?",
    [cutoff],
    (err, rows) => {
      if (err) {
        log("SYSTEM", "CLEANUP", "red", 0,`DB select error: ${err.message}`);
        return;
      }

      if (rows.length === 0) {

        log("SYSTEM", "CLEANUP", "magenta", 0,`No old players to remove`);
      } else {
        log("SYSTEM", "CLEANUP", "magenta", 0,`Found ${rows.length} old players:`);
        rows.forEach(row => {
          log("SYSTEM", "CLEANUP", "magenta", 0,`  - playerId=${row.playerId}, timestamp=${row.timestamp}`);
        });

        // Now remove them from the database
        db.run(
          "DELETE FROM players WHERE timestamp < ?",
          [cutoff],
          function(err) {
            if (err) {
              log("SYSTEM", "CLEANUP", "red", 0,`DB delete error: ${err.message}`);
              return;
            }
            log("SYSTEM", "CLEANUP", "magenta", 0,`Successfully removed ${this.changes} old players`);            
          }
        );
      }
    }
  );
}
// Run cleanup immediately when server starts
removeOldPlayersFromDB();
// Schedule cleanup to run once every 24 hours (86400000 ms)
setInterval(removeOldPlayersFromDB, 24 * 60 * 60 * 1000);

function generatePlayerId() {
  return Math.floor(100000 + Math.random()*900000).toString();
}

function generateUniquePlayerId(callback) {
  const playerId = generatePlayerId();

  db.get(
    "SELECT playerId FROM players WHERE playerId = ?",
    [playerId],
    (err, row) => {
      if (err) {
        return callback(err, null);
      }

      if (row) {
        // ❌ ID already exists → try again
        return generateUniquePlayerId(callback);
      } else {
        // ✅ ID is unique
        return callback(null, playerId);
      }
    }
  );
}

// -------------------- Endpoints --------------------

// Start puzzle
app.post("/start-puzzle", (req, res) => {
  generateUniquePlayerId((err, playerId) => {
    if (err) {
      log("GAME", "START", "red", 0, `ID generation error: ${err.message}`);
      return res.status(500).json({ error: "Failed to start puzzle" });
    }
    const timestamp = Math.floor(Date.now() / 1000);         // current timestamp in seconds

    // Insert the new player into the database
    db.run(
      "INSERT INTO players (playerId, step, timestamp, country) VALUES (?, ?, ?, ?)",
      [playerId, 0, timestamp, null],
      (err) => {
        if (err) {
          log("GAME", "START", "red", playerId,`error=${err.message}`);
          return res.status(500).json({ error: "Failed to start puzzle" });
        }


        log("GAME", "START", "cyan", playerId, `step=0, timestamp=${timestamp}`);
        // Send only playerId to frontend
        res.json({ playerId });
      }
    );
  });
});

// Resume
app.post("/resume", (req, res) => {
  const { playerId } = req.body;

  // Check that playerId was provided
  if (!playerId) {
    log("GAME", "RESUME", "red", 0, `Missing playerId in request`);
    return res.status(400).json({ success: false, message: "playerId missing" });
  }

  // Fetch the player from the database
  db.get(
    "SELECT step FROM players WHERE playerId = ?",
    [playerId],
    (err, row) => {
      if (err) {
        log("GAME", "RESUME", "red", playerId, `DB error: ${err.message}`);
        return res.status(500).json({ success: false, message: "Database error" });
      }

      // If no player found
      if (!row) {
        log("GAME", "RESUME", "red", playerId, `Player not found in DB`);
        return res.status(404).json({ success: false, message: "player not found" });
      }

      // Success: return step
      log("GAME", "RESUME", "cyan", playerId, `stepDB=${row.step}`);
      res.json({ success: true, step: row.step });
    }
  );
});

// Update step
app.post("/update-step", (req, res) => {
  const { playerId, screenStep } = req.body;

  // Check that playerId was provided
  if (!playerId) {
    log("GAME", "UPDATE STEP", "red", playerId, `Missing playerId in request`);
    return res.status(400).json({ success: false, message: "playerId missing" });
  }

  // First get the current step
  db.get(
    "SELECT step FROM players WHERE playerId = ?",
    [playerId],
    (err, row) => {
      if (err) {
        log("GAME", "UPDATE STEP", "red", playerId, `DB select error: ${err.message}`);
        return res.status(500).json({ success: false, message: "Database error" });
      }

      if (!row) {
        log("GAME", "UPDATE STEP", "red", playerId, `Player not found in DB`);
        return res.status(404).json({ success: false, message: "player not found" });
      }

      const currentStep = row.step;

      // If screenStep is not bigger, skip update
      if (screenStep <= currentStep) {
        log("GAME", "STEP UPDATE SKIP", "cyan", playerId, `screenStep=${screenStep}, stepDB=${currentStep}`);
        return res.json({ success: true, skipped: true });
      }

      // Otherwise update step
      db.run(
        "UPDATE players SET step = ? WHERE playerId = ?",
        [screenStep, playerId],
        function (err) {
          if (err) {
            log("GAME", "UPDATE STEP", "red", playerId, `DB error: ${err.message}`);
            return res.status(500).json({ success: false, message: "Database error" });
          }

          log("GAME", "UPDATE STEP", "cyan", playerId, `stepDB=${screenStep}`);
          res.json({ success: true });
        }
      );
    }
  );




  
});
//#endregion GENERAL JS
//#region HSP JS
// -------------------- Text Input Validation --------------------

// Heroes’ Square puzzle (X,Y,Z)
app.post("/xyz-answer", (req, res) => {
  const { playerId, X, Y, Z } = req.body;

  // Validate that playerId exists in the database
  db.get(
    "SELECT playerId FROM players WHERE playerId = ?",
    [playerId],
    (err, row) => {
      if (err) {
        log("GAME", "XYZ PUZZLE", "red", playerId,`DB error: ${err.message}`);
        return res.status(500).json({ correct: false });
      }

      if (!row) {
        // Player does not exist
        log("GAME", "XYZ PUZZLE", "red", playerId,`Player does not exist`);
        return res.status(400).json({ correct: false });
      }

      // Check puzzle answer
      const correct = X === "7" && Y === "4" && Z === "5";
      if (!correct) {
        log("GAME", "XYZ PUZZLE", "cyan", playerId, `Incorrect answer: X=${X}, Y=${Y}, Z=${Z}`);
      }

      // Return result
      res.json({ correct });
    }
  );
});

// Matthias puzzle
app.post("/matthias-answer", (req, res) => {
  const { playerId, answer } = req.body;

  // Validate that playerId exists in the database
  db.get(
    "SELECT playerId FROM players WHERE playerId = ?",
    [playerId],
    (err, row) => {
      if (err) {
        log("GAME", "MATTHIAS", "red", playerId, `DB error: ${err.message}`);
        return res.status(500).json({ correct: false });
      }

      if (!row) {
        // Player does not exist
        log("GAME", "MATTHIAS", "red", playerId, `Player not found in DB`);
        return res.status(400).json({ correct: false });
      }

      // List of valid answers (case-insensitive)
      const valid = [
        "church","Church","a church","A church","a Chuch","A Church","CHURCH","A CHURCH",
        "Matthias church","Matthias Church","matthias church","matthias Church",
        "Mátyás-templom","Mátyástemplom","Mátyás templom"
      ].map(a => a.toLowerCase());

      const correct = valid.includes(answer.toLowerCase().trim());

      // Log incorrect answers
      if (!correct) {
        log("GAME", "MATTHIAS", "cyan", playerId, `Incorrect answer: "${answer}"`);
      }

      // Return result
      res.json({ correct });
    }
  );
});

// Matthias shadow riddle
app.post("/matthiasShadowRiddle-answer", (req, res) => {
  const { playerId, answer } = req.body;

  // Validate that playerId exists in the database
  db.get(
    "SELECT playerId FROM players WHERE playerId = ?",
    [playerId],
    (err, row) => {
      if (err) {
        log("GAME", "MATTSHARIDD", "red", playerId, `DB error: ${err.message}`);
        return res.status(500).json({ correct: false });
      }

      if (!row) {
        // Player does not exist
        log("GAME", "MATTSHARIDD", "red", playerId, `Player not found in DB`);
        return res.status(400).json({ correct: false });
      }

      // List of valid answers (case-insensitive)
      const valid = [
        "Szent István","szent istván","SZENT ISTVÁN","Szent istván","szent István","Szent Istvan","szent istvan","SZENT ISTVAN","Szent istvan","szent Istvan",
        "István I","istván i","ISTVÁN I","Istvan I","istvan i","ISTVAN I",
        "I. István","i. istván","I ISTVÁN","I Istvan","i istvan","I ISTVAN",
        "Saint Stephen","saint stephen","SAINT STEPHEN","St Stephen","st stephen","ST STEPHEN",
        "King Stephen I","king stephen i","KING STEPHEN I","Stephen I of Hungary","stephen i of hungary","STEPHEN I OF HUNGARY"
      ].map(a => a.toLowerCase());

      const correct = valid.includes(answer.toLowerCase().trim());

      // Log incorrect answers
      if (!correct) {
        log("GAME", "MATTSHARIDD", "cyan", playerId, `Incorrect answer: "${answer}"`);
      }

      // Return result
      res.json({ correct });
    }
  );
});

// Szent Istvan Country input (Maybe change around some some things with the return of "correct")
app.post("/country-input", (req, res) => {
  const { playerId, answer } = req.body;

  // Validate playerId and input
  if (!playerId || typeof answer !== "string") {
    log("GAME", "COUNTRY", "cyan", playerId, `Invalid request: answer="${answer}"}`);
    return res.status(400).json({ correct: false });
  }

  // Trim and limit length
  const trimmed = answer.trim();
  if (trimmed.length === 0 || trimmed.length > 30) {
    log("GAME", "COUNTRY", "cyan", playerId, `Input too long or empty: "${trimmed}"`);
    return res.status(400).json({ correct: false });
  }

  // Allow only letters, spaces, and common name characters (accents, hyphens)
  const validNameRegex = /^[a-zA-ZÀ-ÿ\s'-]+$/;
  if (!validNameRegex.test(trimmed)) {
    log("GAME", "COUNTRY", "cyan", playerId, `Invalid characters in input: "${trimmed}"`);
    return res.status(400).json({ correct: false });
  }

  // Check if player exists in the database
  db.get(
    "SELECT playerId FROM players WHERE playerId = ?",
    [playerId],
    (err, row) => {
      if (err) {
        log("GAME", "COUNTRY", "red", playerId, `DB error: ${err.message}"`);
        return res.status(500).json({ correct: false });
      }

      if (!row) {
        // Player does not exist
        log("GAME", "COUNTRY", "red", playerId, `Player not found in DB`);
        return res.status(400).json({ correct: false });
      }

      // Player exists, update the country field
      db.run(
        "UPDATE players SET country = ? WHERE playerId = ?",
        [trimmed, playerId],
        function (err) {
          if (err) {
            log("GAME", "COUNTRY", "red", playerId, `Failed to update country in DB: ${err.message}`);
            return res.status(500).json({ correct: false });
          }

          log("GAME", "COUNTRY", "cyan", playerId, `Country updated to: "${trimmed}"`);
          res.json({ correct: true });
        }
      );
    }
  );
});

app.post("/brunn-input", (req, res) => {
  const { playerId, answer } = req.body;

  // Check if player exists in the database
  db.get(
    "SELECT playerId FROM players WHERE playerId = ?",
    [playerId],
    (err, row) => {
      if (err) {
        log("GAME", "SECRET WELL", "red", playerId, `DB error: ${err.message}`);
        return res.status(500).json({ correct: false });
      }

      if (!row) {
        // Player does not exist
        log("GAME", "SECRET WELL", "red", playerId, `Player not found in DB`);
        return res.status(400).json({ correct: false });
      }

      // List of valid answers (case-insensitive)
      const valid = [
        "Titkos kút","titkos kút","TITKOS KÚT","Titkos Kút","titkos Kút",
        "Titkos kut","titkos kut","TITKOS KUT","Titkos Kut","titkos Kut",
        "titkoskút","TITKOSKÚT","Titkoskút",
        "titkoskut","TITKOSKUT","Titkoskut"
      ].map(a => a.toLowerCase());

      const correct = valid.includes(answer.toLowerCase().trim());

      // Log incorrect answers
      if (!correct) {
        log("GAME", "SECRET WELL", "cyan", playerId, `Incorrect answer: "${answer}"`);
      }

      // Return result
      res.json({ correct });
    }
  );
});

app.post("/djup-input", (req, res) => {
  const { playerId, answer } = req.body;

  // Check if player exists in the database
  db.get(
    "SELECT playerId FROM players WHERE playerId = ?",
    [playerId],
    (err, row) => {
      if (err) {
        log("GAME", "DOW RIDDLE", "red", playerId, `DB error: ${err.message}`);
        return res.status(500).json({ correct: false });
      }

      if (!row) {
        // Player does not exist
        log("GAME", "DOW RIDDLE", "red", playerId, `Player not found in DB`);
        return res.status(400).json({ correct: false });
      }

      // List of valid answers (case-insensitive)
      const valid = ["971", "971m", "971 m"].map(a => a.toLowerCase());

      const correct = valid.includes(answer.toLowerCase().trim());

      // Log incorrect answers
      if (!correct) {
        log("GAME", "DOW RIDDLE", "cyan", playerId, `Incorrect answer: "${answer}"`);
      }

      // Return result
      res.json({ correct });
    }
  );
});

app.post("/copper-input", (req, res) => {
  const { playerId, answer } = req.body;

  // Check if player exists in the database
  db.get(
    "SELECT playerId FROM players WHERE playerId = ?",
    [playerId],
    (err, row) => {
      if (err) {
        log("GAME", "COPPERPICRIDD", "red", playerId, `DB error: ${err.message}`);
        return res.status(500).json({ correct: false });
      }

      if (!row) {
        // Player does not exist
        log("GAME", "COPPERPICRIDD", "red", playerId, `Player not found in DB:`);
        return res.status(400).json({ correct: false });
      }

      // List of valid answers (case-insensitive)
      const valid = ["Árpád","árpád","ÁRPÁD","Arpad","arpad","ARPAD"].map(a => a.toLowerCase());

      const correct = valid.includes(answer.toLowerCase().trim());

      // Log incorrect answers
      if (!correct) {
        log("GAME", "COPPERPICRIDD", "cyan", playerId, `Incorrect answer: "${answer}"`);
      }

      // Return result
      res.json({ correct });
    }
  );
});

app.post("/finalRiddle-input", (req, res) => {
  const { playerId, answer } = req.body;

  // Check if player exists in the database
  db.get(
    "SELECT playerId FROM players WHERE playerId = ?",
    [playerId],
    (err, row) => {
      if (err) {
        log("GAME", "FINAL RIDDLE", "red", playerId, `DB error: ${err.message}`);
        return res.status(500).json({ correct: false });
      }

      if (!row) {
        // Player does not exist
        log("GAME", "FINAL RIDDLE", "red", playerId, ` Player not found in DB`);
        return res.status(400).json({ correct: false });
      }

      // List of valid answers (case-insensitive)
      const valid = [
        "bow","bow and arrow","bow & arrow","bow and arrows","bow & arrows",
        "the bow","a bow","the bow and arrow","a bow and arrow",
        "bow arrow","bow-arrow","bow+arrow",
        "bow n arrow","bow n arrows","bow n' arrow",
        "archer bow","archery bow"
      ].map(a => a.toLowerCase());

      const correct = valid.includes(answer.toLowerCase().trim());

      // Log incorrect answers
      if (!correct) {
        log("GAME", "FINAL RIDDLE", "cyan", playerId, `Incorrect answer: "${answer}"`);
      }

      // Return result
      res.json({ correct });
    }
  );
});
//#endregion HSP JS

app.listen(PORT, ()=>log("SYSTEM", "STARTUP", "magenta", 0, `Backend running on http://localhost:${PORT}`));
