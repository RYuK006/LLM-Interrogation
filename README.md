# 🕵️‍♂️ LLM Interrogation

Welcome to **LLM Interrogation**, an AI-powered detective game. Step into the interrogation room, review case files, and question dynamic, procedurally generated suspects using a world-class Large Language Model (LLM) backend. Your goal: unravel their alibis and find the killer before time runs out.

![Game UI Example](https://gcdnb.pbrd.co/images/placeholder.png) *(Replace with actual screenshot)*

## 🌟 Features

- **80 Procedurally Generated Cases**: Dive into a massive array of unique interrogation scenarios. Every case comes with a distinct location, victim, dynamic suspects, and a designated killer.
- **True AI Interrogation**: Question suspects naturally using real-time inference powered by **Groq's Free API** running the massive `llama-3.3-70b-versatile` model. Expect zero latency, high-intelligence responses, and suspects that stick strictly to their 5-minute schedule constraints.
- **Cyberpunk Hacking UI**: A fully offline, visually stunning GUI built with HTML/TailwindCSS that mirrors the lore of an isolated, futuristic interrogation system.
- **Dynamic Evidence & Backgrounds**: Real-time background generation for crime scenes powered by `image.pollinations.ai`, bringing every location to life.
- **Interactive Detective Tools**: Use the integrated Case Selection archive to choose your next mission, take automated notes in your Detective Notebook, and navigate the dramatic Accusation flow to close the case.
- **100% Local Execution**: While the AI brain runs via Groq, the game architecture (UI, backend logic, and case generation) runs entirely locally on your Windows machine, completely decoupled from heavy local hardware requirements.

## 🚀 Getting Started

There are two primary ways to play the game depending on your setup preferences. Both require python to be installed on your system.

### Option 1: Native Desktop Executable (Recommended)
This approach packages the entire Python backend, dependencies, and frontend UI into a single `.exe` file for a seamless desktop experience.

1. Ensure **Python 3.10+** is installed and added to your system PATH.
2. Navigate to the main project folder.
3. Double-click the `Install_Game.bat` script. 
   - *This will automatically install required dependencies (including PyInstaller) and compile the game into a standalone executable.*
4. Once compilation is complete, open the newly created `dist/` folder.
5. Double-click `LLM_Interrogation.exe` to launch the game window natively!

### Option 2: Run via Python Script Directly
If you prefer running the raw source without packaging it:

1. Navigate to the `LLM_Interrogation_Game` directory.
2. Double-click `RUN_GAME.bat`.
   - *This script automatically uses `pip` to install the dependencies outlined in `requirements.txt` and directly executes `python LLM_Interrogation.py`.*
3. The server will start, and the game window will appear.

## 🏗️ Architecture & Tech Stack

- **Backend**: Python (Handles API routing, PyWebView initialization, and LLM prompting logic).
- **Frontend**: HTML, Vanilla JS, and Localized TailwindCSS (`tailwind-local.css`) ensuring 100% offline UI rendering.
- **LLM Engine**: Groq Cloud API (`llama-3.3-70b-versatile`) for instantaneous, highly capable character roleplay without needing a local GPU.
- **Data**: `levels.json` containing the 80 procedurally generated murder-mystery schedules and parameters.
- **Desktop Window Management**: PyWebView to render the futuristic web UI as a native desktop application.

## 📁 Repository Structure

```text
├── LLM_Interrogation/           # Main project directory (Executables & Build scripts)
│   ├── Install_Game.bat         # Automated build script combining PyInstaller logic
│   ├── LLM_Interrogation.py     # Main application entry point & local server integration
│   ├── server.py                # Server backend logic managing LLM API requests
│   ├── frontend/                # Offline Tailwind UI, HTML, JS, and CSS assets
│   ├── levels.json              # 80-level procedural case parameter database
│   └── requirements.txt         # Python library dependencies
├── LLM_Interrogation_Game/      # Clean standalone python-execution folder
│   └── RUN_GAME.bat             # Direct run script bypassing .exe packaging
└── LLM_Interrogation_Test/      # Deprecated R&D testing environments (Local LLM attempts)
```

## 📜 License

[MIT License](LICENSE) - Feel free to modify, distribute, and build your own cases!
