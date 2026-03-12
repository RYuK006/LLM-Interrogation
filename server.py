from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Dict, Any
import json
import httpx
import os
import sys

# Determine the base path regardless of whether we are running in PyInstaller or standard python
if getattr(sys, 'frozen', False):
    # If bundled via Pyinstaller
    base_path = sys._MEIPASS
else:
    base_path = os.path.dirname(os.path.abspath(__file__))

# Initialize the FastAPI app
app = FastAPI(title="LLM Interrogation Local API")

# Setup CORS (Crucial for allowing your webpage to talk to this backend)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from fastapi.staticfiles import StaticFiles

# --- DATA MODELS ---
class ChatMessage(BaseModel):
    role: str # "user" or "assistant"
    content: str

class InterrogationRequest(BaseModel):
    level_id: int
    suspect_id: str     
    message: str        
    history: List[ChatMessage] = [] 

class VitalsRequest(BaseModel):
    level_id: int
    suspect_id: str
    history: List[ChatMessage] = []

class AccusationRequest(BaseModel):
    level_id: int
    accused_suspect_id: str
    motive_provided: str

class StorylineRequest(BaseModel):
    level_id: int

# --- LOAD LEVEL DATA ---
LEVELS_FILE = "levels.json"
levels_data = []

def load_levels():
    global levels_data
    file_path = os.path.join(base_path, LEVELS_FILE)
    if os.path.exists(file_path):
        with open(file_path, "r") as f:
            levels_data = json.load(f)
            
load_levels()

def get_level(level_id: int):
    for lvl in levels_data:
        if lvl["level_id"] == level_id:
            return lvl
    return None

def get_suspect(level: dict, suspect_id: str):
    for suspect in level["suspects"]:
        if suspect["id"] == suspect_id:
            return suspect
    return None

# --- THE API ENDPOINTS ---

@app.get("/levels")
async def get_all_levels():
    """Returns basic info for the level select screen."""
    summaries = []
    for lvl in levels_data:
        summaries.append({
            "level_id": lvl["level_id"],
            "title": lvl["title"],
            "location": lvl["location"],
            "description": lvl["description"],
            # Only send basic suspect info to frontend, DO NOT send timelines or is_killer flag
            "suspects": [{"id": s["id"], "name": s["name"], "role": s["role"]} for s in lvl["suspects"]]
        })
    return summaries

@app.post("/interrogate")
async def interrogate_suspect(request: InterrogationRequest):
    level = get_level(request.level_id)
    if not level:
        raise HTTPException(status_code=404, detail="Level not found")
        
    suspect = get_suspect(level, request.suspect_id)
    if not suspect:
        raise HTTPException(status_code=404, detail="Suspect not found in this level")

    try:
        # Construct the OpenAI-compatible request payload for llama.cpp server
        system_prompt = suspect["system_prompt"]
        
        messages = [{"role": "system", "content": system_prompt}]
        
        for msg in request.history:
            messages.append({
                "role": msg.role,
                "content": msg.content
            })
            
        messages.append({"role": "user", "content": request.message})

        # Load AI server config
        import configparser
        AI_URL = "http://127.0.0.1:8080/v1/chat/completions"
        api_key = ""
        model = ""
        
        if os.path.exists("config.ini"):
            config = configparser.ConfigParser()
            config.read("config.ini")
            if "AI_SERVER" in config:
                custom_url = config["AI_SERVER"].get("URL", "").strip()
                if custom_url:
                    AI_URL = f"{custom_url}/v1/chat/completions"
        # Build request headers
        headers = {
            "Content-Type": "application/json",
            "Authorization": "Bearer YOUR_API_KEY_HERE"
        }

        # Build request body
        body = {
            "messages": messages,
            "temperature": 0.3,
            "max_tokens": 150,
            "model": "llama-3.3-70b-versatile"
        }

        # Send request to the AI server
        async with httpx.AsyncClient() as client:
            response = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                json=body,
                headers=headers,
                timeout=30.0
            )
            
            if response.status_code != 200:
                raise HTTPException(status_code=500, detail=f"LLM Server Error ({response.status_code}): {response.text[:200]}")
                
            data = response.json()
            reply = data["choices"][0]["message"]["content"]

        return {"suspect_response": reply}

    except httpx.RequestError as e:
        raise HTTPException(status_code=500, detail=f"Cannot connect to AI server. Error: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"AI Engine Error: {str(e)}")

@app.post("/vitals")
async def get_suspect_vitals(request: VitalsRequest):
    level = get_level(request.level_id)
    if not level:
        raise HTTPException(status_code=404, detail="Level not found")
        
    suspect = get_suspect(level, request.suspect_id)
    if not suspect:
        raise HTTPException(status_code=404, detail="Suspect not found in this level")

    try:
        messages = [
            {"role": "system", "content": f"You are analyzing the physiological vitals of a suspect named {suspect['name']} during an interrogation. Based on the recent conversation history, estimate their current heart rate (BPM, integer between 60 and 160), stress level (integer percentage, 0-100), and neural activity status (a single descriptive word like 'CALM', 'SPIKING', 'ERRATIC', or 'ELEVATED'). Respond ONLY with a valid JSON object with the keys 'heart_rate', 'stress_level', and 'neural_activity'."}
        ]
        
        # Add the last 5 messages to the context
        for msg in request.history[-5:]:
            messages.append({
                "role": msg.role,
                "content": msg.content
            })

        import configparser
        AI_URL = "https://api.groq.com/openai/v1/chat/completions"
        api_key = "YOUR_API_KEY_HERE"
        
        if os.path.exists("config.ini"):
            config = configparser.ConfigParser()
            config.read("config.ini")
            if "AI_SERVER" in config:
                custom_url = config["AI_SERVER"].get("URL", "").strip()
                if custom_url:
                    AI_URL = f"{custom_url}/v1/chat/completions"

        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}"
        }

        body = {
            "messages": messages,
            "temperature": 0.4,
            "max_tokens": 100,
            "model": "llama-3.3-70b-versatile",
            "response_format": {"type": "json_object"}
        }

        async with httpx.AsyncClient() as client:
            response = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                json=body,
                headers=headers,
                timeout=15.0
            )
            
            if response.status_code != 200:
                raise HTTPException(status_code=500, detail=f"LLM Server Error ({response.status_code})")
                
            data = response.json()
            reply = data["choices"][0]["message"]["content"]
            vitals = json.loads(reply)
            return vitals

    except Exception as e:
        # Fallback vitals if AI generation fails
        return {
            "heart_rate": 85,
            "stress_level": 40,
            "neural_activity": "UNKNOWN"
        }

@app.post("/accuse")
async def accuse_suspect(request: AccusationRequest):
    level = get_level(request.level_id)
    if not level:
        raise HTTPException(status_code=404, detail="Level not found")
        
    accused_suspect = get_suspect(level, request.accused_suspect_id)
    if not accused_suspect:
        raise HTTPException(status_code=404, detail="Accused suspect not found in this level")
        
    actual_killer = [s for s in level["suspects"] if s["is_killer"]][0]
    
    is_correct_person = (accused_suspect["id"] == actual_killer["id"])
    
    # In a full game, we might use an LLM API call here to evaluate if request.motive_provided
    # semantically matches the actual_killer["motive"]. For now, we return the factual outcome.
    
    if is_correct_person:
        return {
            "success": True,
            "message": f"Correct. {actual_killer['name']} was the culprit.",
            "actual_motive": level["solution"]["motive"]
        }
    else:
        return {
            "success": False,
            "message": f"Incorrect. The High Command has rejected your theory. The real culprit has escaped.",
            "actual_killer": actual_killer["name"],
            "actual_motive": level["solution"]["motive"]
        }

@app.post("/generate_storyline")
async def generate_storyline(request: StorylineRequest):
    level = get_level(request.level_id)
    if not level:
        raise HTTPException(status_code=404, detail="Level not found")
        
    suspect_prompts = []
    for s in level["suspects"]:
        suspect_prompts.append(f"Subject {s['name']} ({s['role']}): {s['system_prompt'][:300]}")
    
    combined_context = "\n".join(suspect_prompts)
    
    messages = [
        {"role": "system", "content": "You are a master storyteller writing the opening hook for a cyberpunk detective game."},
        {"role": "user", "content": f"Below are the backgrounds of the suspects in a crime. Based on them, write a highly detailed, suspenseful, and atmospheric paragraph (around 100-150 words) describing the scenario the detective is walking into. Set the scene, establish the mood, and outline the high stakes. Do NOT reveal the killer under any circumstances.\n\n{combined_context}"}
    ]

    import configparser
    AI_URL = "http://127.0.0.1:8080/v1/chat/completions"
    
    if os.path.exists("config.ini"):
        config = configparser.ConfigParser()
        config.read("config.ini")
        if "AI_SERVER" in config:
            custom_url = config["AI_SERVER"].get("URL", "").strip()
            if custom_url:
                AI_URL = f"{custom_url}/v1/chat/completions"
                
    headers = {
        "Content-Type": "application/json",
        "Authorization": "Bearer YOUR_API_KEY_HERE"
    }

    body = {
        "messages": messages,
        "temperature": 0.7,
        "max_tokens": 250,
        "model": "llama-3.3-70b-versatile"
    }

    try:
        async with httpx.AsyncClient() as client:
            response = await client.post(
                AI_URL,
                json=body,
                headers=headers,
                timeout=15.0
            )
            
            if response.status_code == 200:
                data = response.json()
                reply = data["choices"][0]["message"]["content"]
                return {"storyline": reply.strip(' "')}
            else:
                return {"storyline": "Data corrupted. Immediate investigation required."}
    except Exception:
        return {"storyline": "Signal lost. Commencing blind field operation."}

# Mount the frontend static files at the root
frontend_path = os.path.join(base_path, "frontend")
app.mount("/", StaticFiles(directory=frontend_path, html=True), name="frontend")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)
