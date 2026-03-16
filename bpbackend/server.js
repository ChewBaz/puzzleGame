//#region BACKBONE JS
const express = require("express");
const cors = require("cors");
const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
//#endregion BACKBONE JS
//#region DB INIT JS
const sqlite3 = require("sqlite3").verbose();
const db = new sqlite3.Database("./players.db");

db.run(`
  CREATE TABLE IF NOT EXISTS players (
    playerId TEXT PRIMARY KEY,
    step INTEGER,
    timestamp INTEGER,
    country TEXT
  )
`);
//#endregion DB INIT JS

//#region GENERAL JS

// -------------------- CLEANUP OLD PLAYERS --------------------

// Function to remove players whose timestamp is older than 30 days
function removeOldPlayersFromDB() {
  // Calculate the cutoff timestamp (30 days ago in seconds)
  const THIRTY_DAYS_IN_SECONDS = 30 * 24 * 60 * 60;
  const cutoff = Math.floor(Date.now() / 1000) - THIRTY_DAYS_IN_SECONDS;

  console.log(`[CLEANUP] Checking for players older than ${cutoff} (30 days ago)`);

  // First, get all players older than cutoff to log them
  db.all(
    "SELECT playerId, timestamp FROM players WHERE timestamp < ?",
    [cutoff],
    (err, rows) => {
      if (err) {
        console.log(`[CLEANUP FAIL] DB select error: ${err.message}`);
        return;
      }

      if (rows.length === 0) {
        console.log(`[CLEANUP] No old players to remove`);
      } else {
        console.log(`[CLEANUP] Found ${rows.length} old players:`);
        rows.forEach(row => {
          console.log(`  - playerId=${row.playerId}, timestamp=${row.timestamp}`);
        });

        // Now remove them from the database
        db.run(
          "DELETE FROM players WHERE timestamp < ?",
          [cutoff],
          function(err) {
            if (err) {
              console.log(`[CLEANUP FAIL] DB delete error: ${err.message}`);
              return;
            }
            console.log(`[CLEANUP] Successfully removed ${this.changes} old players`);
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

// -------------------- Endpoints --------------------

// Start puzzle
app.post("/start-puzzle", (req, res) => {
  const playerId = generatePlayerId();                     // generate a new playerId
  const timestamp = Math.floor(Date.now() / 1000);         // current timestamp in seconds

  // Insert the new player into the database
  db.run(
    "INSERT INTO players (playerId, step, timestamp, country) VALUES (?, ?, ?, ?)",
    [playerId, 0, timestamp, null],
    (err) => {
      if (err) {
        console.log(`[START FAIL] player=${playerId} error=${err.message}`);
        return res.status(500).json({ error: "Failed to start puzzle" });
      }

      console.log(`[START] player=${playerId}, step=0, timestamp=${timestamp}`);
      // Send only playerId to frontend
      res.json({ playerId });
    }
  );
});

// Resume
app.post("/resume", (req, res) => {
  const { playerId } = req.body;

  // Check that playerId was provided
  if (!playerId) {
    console.log(`[RESUME FAIL] Missing playerId in request`);
    return res.status(400).json({ success: false, message: "playerId missing" });
  }

  // Fetch the player from the database
  db.get(
    "SELECT step FROM players WHERE playerId = ?",
    [playerId],
    (err, row) => {
      if (err) {
        console.log(`[RESUME FAIL] DB error for player=${playerId}: ${err.message}`);
        return res.status(500).json({ success: false, message: "Database error" });
      }

      // If no player found
      if (!row) {
        console.log(`[RESUME FAIL] player=${playerId} not found in DB`);
        return res.status(404).json({ success: false, message: "player not found" });
      }

      // Success: return step
      console.log(`[RESUME] player=${playerId}, step=${row.step}`);
      res.json({ success: true, step: row.step });
    }
  );
});

// Update step
app.post("/update-step", (req, res) => {
  const { playerId, screenStep } = req.body;

  // Check that playerId was provided
  if (!playerId) {
    console.log(`[UPDATE FAIL] Missing playerId in request`);
    return res.status(400).json({ success: false, message: "playerId missing" });
  }



  // First get the current step
  db.get(
    "SELECT step FROM players WHERE playerId = ?",
    [playerId],
    (err, row) => {
      if (err) {
        console.log(`[UPDATE FAIL] player=${playerId} DB select error: ${err.message}`);
        return res.status(500).json({ success: false, message: "Database error" });
      }

      if (!row) {
        console.log(`[UPDATE FAIL] player=${playerId} not found in DB`);
        return res.status(404).json({ success: false, message: "player not found" });
      }

      const currentStep = row.step;

      // If screenStep is not bigger, skip update
      if (screenStep <= currentStep) {
        console.log(`[SKIP] player=${playerId}, screenStep=${screenStep}, currentStep=${currentStep}`);
        return res.json({ success: true, skipped: true });
      }

      // Otherwise update step
      db.run(
        "UPDATE players SET step = ? WHERE playerId = ?",
        [screenStep, playerId],
        function (err) {
          if (err) {
            console.log(`[UPDATE FAIL] player=${playerId} DB error: ${err.message}`);
            return res.status(500).json({ success: false, message: "Database error" });
          }

          console.log(`[UPDATE] player=${playerId}, newStep=${screenStep}`);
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
        console.log(`[XYZ PUZZLE FAIL] DB error for player=${playerId}: ${err.message}`);
        return res.status(500).json({ correct: false });
      }

      if (!row) {
        // Player does not exist
        console.log(`[XYZ PUZZLE FAIL] Player doesnot exist ${playerId}`);
        return res.status(400).json({ correct: false });
      }

      // Check puzzle answer
      const correct = X === "7" && Y === "4" && Z === "5";
      if (!correct) {
        console.log(`[XYZ PUZZLE] Player ${playerId} answered incorrectly: X=${X}, Y=${Y}, Z=${Z}`);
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
        console.log(`[MATTHIAS] DB error for player=${playerId}: ${err.message}`);
        return res.status(500).json({ correct: false });
      }

      if (!row) {
        // Player does not exist
        console.log(`[MATTHIAS] Player not found in DB: ${playerId}`);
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
        console.log(`[MATTHIAS] Player ${playerId} answered incorrectly: "${answer}"`);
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
        console.log(`[MathhiasShadowRiddle] DB error for player=${playerId}: ${err.message}`);
        return res.status(500).json({ correct: false });
      }

      if (!row) {
        // Player does not exist
        console.log(`[MathhiasShadowRiddle] Player not found in DB: ${playerId}`);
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
        console.log(`[MathhiasShadowRiddle] Player ${playerId} answered incorrectly: "${answer}"`);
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
    console.log(`[COUNTRY] Invalid request: playerId=${playerId}, answer=${answer}`);
    return res.status(400).json({ correct: false });
  }

  // Trim and limit length
  const trimmed = answer.trim();
  if (trimmed.length === 0 || trimmed.length > 30) {
    console.log(`[COUNTRY] Input too long or empty for player=${playerId}: "${trimmed}"`);
    return res.status(400).json({ correct: false });
  }

  // Allow only letters, spaces, and common name characters (accents, hyphens)
  const validNameRegex = /^[a-zA-ZÀ-ÿ\s'-]+$/;
  if (!validNameRegex.test(trimmed)) {
    console.log(`[COUNTRY] Invalid characters in input for player=${playerId}: "${trimmed}"`);
    return res.status(400).json({ correct: false });
  }

  // Check if player exists in the database
  db.get(
    "SELECT playerId FROM players WHERE playerId = ?",
    [playerId],
    (err, row) => {
      if (err) {
        console.log(`[COUNTRY] DB error for player=${playerId}: ${err.message}`);
        return res.status(500).json({ correct: false });
      }

      if (!row) {
        // Player does not exist
        console.log(`[COUNTRY] Player not found in DB: ${playerId}`);
        return res.status(400).json({ correct: false });
      }

      // Player exists, update the country field
      db.run(
        "UPDATE players SET country = ? WHERE playerId = ?",
        [trimmed, playerId],
        function (err) {
          if (err) {
            console.log(`[COUNTRY] Failed to update country for player=${playerId}: ${err.message}`);
            return res.status(500).json({ correct: false });
          }

          console.log(`[COUNTRY] Player ${playerId} Country updated to: "${trimmed}"`);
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
        console.log(`[SECRET WELL] DB error for player=${playerId}: ${err.message}`);
        return res.status(500).json({ correct: false });
      }

      if (!row) {
        // Player does not exist
        console.log(`[SECRET WELL] Player not found in DB: ${playerId}`);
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
        console.log(`[SECRET WELL] Player ${playerId} answered incorrectly: "${answer}"`);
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
        console.log(`[DOW Riddle] DB error for player=${playerId}: ${err.message}`);
        return res.status(500).json({ correct: false });
      }

      if (!row) {
        // Player does not exist
        console.log(`[DOW Riddle] Player not found in DB: ${playerId}`);
        return res.status(400).json({ correct: false });
      }

      // List of valid answers (case-insensitive)
      const valid = ["971", "971m", "971 m"].map(a => a.toLowerCase());

      const correct = valid.includes(answer.toLowerCase().trim());

      // Log incorrect answers
      if (!correct) {
        console.log(`[DOW Riddle] Player ${playerId} answered incorrectly: "${answer}"`);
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
        console.log(`[CopperPic Riddle] DB error for player=${playerId}: ${err.message}`);
        return res.status(500).json({ correct: false });
      }

      if (!row) {
        // Player does not exist
        console.log(`[CopperPic Riddle] Player not found in DB: ${playerId}`);
        return res.status(400).json({ correct: false });
      }

      // List of valid answers (case-insensitive)
      const valid = ["Árpád","árpád","ÁRPÁD","Arpad","arpad","ARPAD"].map(a => a.toLowerCase());

      const correct = valid.includes(answer.toLowerCase().trim());

      // Log incorrect answers
      if (!correct) {
        console.log(`[CopperPic Riddle] Player ${playerId} answered incorrectly: "${answer}"`);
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
        console.log(`[FinalRiddle] DB error for player=${playerId}: ${err.message}`);
        return res.status(500).json({ correct: false });
      }

      if (!row) {
        // Player does not exist
        console.log(`[FinalRiddle] Player not found in DB: ${playerId}`);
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
        console.log(`[FinalRiddle] Player ${playerId} answered incorrectly: "${answer}"`);
      }

      // Return result
      res.json({ correct });
    }
  );
});
//#endregion HSP JS

app.listen(PORT, ()=>console.log(`Backend running on http://localhost:${PORT}`));
