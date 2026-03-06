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
// In-memory player storage
const players = {};
//#region GENERAL JS
function generatePlayerId() {
  return Math.floor(100000 + Math.random()*900000).toString();
}

function setPlayerTimeout(playerId) {
  if(players[playerId]?.timeoutId) clearTimeout(players[playerId]);

  players[playerId].timeoutId = setTimeout(()=>{
    console.log(`[TIMEOUT] Removing player ${playerId}`);
    delete players[playerId];
  }, 360000); // 6 min
}

// -------------------- Endpoints --------------------

// Start puzzle
app.post("/start-puzzle",(req,res)=>{
  const playerId = generatePlayerId();
  players[playerId] = { step:0, puzzleId:0 };
  setPlayerTimeout(playerId);

  console.log(`[START] player=${playerId}, step=0`);
  res.json({ playerId, step:0 });
});

// Resume
app.post("/resume",(req,res)=>{
  const { playerId } = req.body;
  if(!playerId || !players[playerId]){
    console.log(`[RESUME FAIL] player=${playerId}`);
    return res.status(400).json({ success:false });
  }

  console.log(`[RESUME] player=${playerId}, step=${players[playerId].step}`);
  res.json({ success:true, step:players[playerId].step });
});

// Update step
app.post("/update-step",(req,res)=>{
  const { playerId } = req.body;
  if(!playerId || !players[playerId]){
    console.log(`[UPDATE FAIL] player=${playerId}`);
    return res.status(400).json({ success:false });
  }

  players[playerId].step = players[playerId].step + 1;
  console.log(`[UPDATE] player=${playerId}, newStep=${players[playerId].step}`);
  res.json({ success:true });
});
//#endregion GENERAL JS
//#region HSP JS
// -------------------- Text Input Validation --------------------

// Heroes’ Square puzzle (X,Y,Z)
app.post("/xyz-answer",(req,res)=>{
  const { playerId, X,Y,Z } = req.body;
  if(!playerId || !players[playerId]){
    return res.status(400).json({ correct:false });
  }

  const correct = X==="7" && Y==="4" && Z==="5";
  if(!correct) console.log(`[XYZ PUZZLE] Player ${playerId} answered incorrectly: X=${X}, Y=${Y}, Z=${Z}`);

  res.json({ correct });
});

// Matthias puzzle
app.post("/matthias-answer",(req,res)=>{
  const { playerId, answer } = req.body;
  if(!playerId || !players[playerId]){
    return res.status(400).json({ correct:false });
  }

  const valid = [
    "church","Church","a church","A church","a Chuch","A Church","CHURCH","A CHURCH",
    "Matthias church","Matthias Church","matthias church","matthias Church",
    "Mátyás-templom","Mátyástemplom","Mátyás templom"
  ].map(a => a.toLowerCase());

  const correct = valid.includes(answer.toLowerCase().trim());
  if(!correct) console.log(`[MATTHIAS] Player ${playerId} answered incorrectly: "${answer}"`);

  res.json({ correct });
});

// Matthias shadow riddle
app.post("/matthiasShadowRiddle-answer",(req,res)=>{
  const { playerId, answer } = req.body;
  if(!playerId || !players[playerId]){
    return res.status(400).json({ correct:false });
  }

  const valid = [
    "Szent István","szent istván","SZENT ISTVÁN","Szent istván","szent István","Szent Istvan","szent istvan","SZENT ISTVAN","Szent istvan","szent Istvan",
    "István I","istván i","ISTVÁN I","Istvan I","istvan i","ISTVAN I",
    "I. István","i. istván","I ISTVÁN","I Istvan","i istvan","I ISTVAN",
    "Saint Stephen","saint stephen","SAINT STEPHEN","St Stephen","st stephen","ST STEPHEN",
    "King Stephen I","king stephen i","KING STEPHEN I","Stephen I of Hungary","stephen i of hungary","STEPHEN I OF HUNGARY"
  ].map(a => a.toLowerCase());

  const correct = valid.includes(answer.toLowerCase().trim());
  if(!correct) console.log(`[MathhiasShadowRiddle] Player ${playerId} answered incorrectly: "${answer}"`);

  res.json({ correct });
});

// Szent Istvan Country input (Maybe change around some some things with the return of "correct")
app.post("/country-input",(req,res)=>{
  const { playerId, answer } = req.body;
  if(!playerId || !players[playerId]){
    return res.status(400).json({ correct:false });
  }

  //LOG IT TO DATABASE HERE ALSO
  console.log(`[COUNTRY] Player ${playerId} Country: "${answer}"`);
  correct = true;
  res.json({ correct });
});

app.post("/brunn-input",(req,res)=>{
  const { playerId, answer } = req.body;
  if(!playerId || !players[playerId]){
    return res.status(400).json({ correct:false });
  }

  const valid = [
    "Titkos kút","titkos kút","TITKOS KÚT","Titkos Kút","titkos Kút",
    "Titkos kut","titkos kut","TITKOS KUT","Titkos Kut","titkos Kut",
    "titkoskút","TITKOSKÚT","Titkoskút",
    "titkoskut","TITKOSKUT","Titkoskut"
  ].map(a => a.toLowerCase());

  const correct = valid.includes(answer.toLowerCase().trim());
  if(!correct) console.log(`[SECRET WELL] Player ${playerId} answered incorrectly: "${answer}"`);

  res.json({ correct });
});

app.post("/djup-input",(req,res)=>{
  const { playerId, answer } = req.body;
  if(!playerId || !players[playerId]){
    return res.status(400).json({ correct:false });
  }

  const valid = [
    "971", "971m", "971 m"
  ].map(a => a.toLowerCase());

  const correct = valid.includes(answer.toLowerCase().trim());
  if(!correct) console.log(`[DOW Riddle] Player ${playerId} answered incorrectly: "${answer}"`);

  res.json({ correct });
});

app.post("/copper-input",(req,res)=>{
  const { playerId, answer } = req.body;
  if(!playerId || !players[playerId]){
    return res.status(400).json({ correct:false });
  }

  const valid = [
    "Árpád","árpád","ÁRPÁD",
    "Arpad","arpad","ARPAD"
  ].map(a => a.toLowerCase());

  const correct = valid.includes(answer.toLowerCase().trim());
  if(!correct) console.log(`[CopperPic Riddle] Player ${playerId} answered incorrectly: "${answer}"`);

  res.json({ correct });
});

app.post("/finalRiddle-input",(req,res)=>{
  const { playerId, answer } = req.body;
  if(!playerId || !players[playerId]){
    return res.status(400).json({ correct:false });
  }

  const valid = [
    "bow","Bow","BOW","bOw","boW","BoW","bOW","BOw",

    "bow and arrow","Bow and arrow","bow and Arrow","Bow and Arrow","BOW AND ARROW",
    "bow & arrow","Bow & arrow","bow & Arrow","Bow & Arrow","BOW & ARROW",

    "bow and arrows","Bow and arrows","Bow and Arrows","BOW AND ARROWS",
    "bow & arrows","Bow & arrows","Bow & Arrows","BOW & ARROWS",

    "the bow","The bow","THE BOW",
    "a bow","A bow","A Bow","A BOW",

    "the bow and arrow","The bow and arrow","The Bow and Arrow","THE BOW AND ARROW",
    "a bow and arrow","A bow and arrow","A Bow and Arrow","A BOW AND ARROW",

    "bow arrow","Bow arrow","Bow Arrow","BOW ARROW",

    "bow-arrow","Bow-Arrow","BOW-ARROW",
    "bow+arrow","Bow+Arrow","BOW+ARROW",

    "bow n arrow","Bow n arrow","Bow N Arrow","BOW N ARROW",
    "bow n arrows","Bow n arrows","Bow N Arrows","BOW N ARROWS",

    "bow n' arrow","Bow n' arrow","Bow N' Arrow","BOW N' ARROW",

    "archer bow","Archer bow","Archer Bow","ARCHER BOW",
    "archery bow","Archery bow","Archery Bow","ARCHERY BOW"
  ].map(a => a.toLowerCase());

  const correct = valid.includes(answer.toLowerCase().trim());
  if(!correct) console.log(`[FinalRiddle] Player ${playerId} answered incorrectly: "${answer}"`);

  res.json({ correct });
});
//#endregion HSP JS

app.listen(PORT, ()=>console.log(`Backend running on http://localhost:${PORT}`));
