import os
import sys
import time
import zipfile
import urllib.request
import subprocess
import threading
# PyInstaller base path resolution
if getattr(sys, 'frozen', False):
    base_path = sys._MEIPASS
    exe_dir = os.path.dirname(os.path.abspath(sys.executable)) # Folder where the user put the .exe
else:
    base_path = os.path.dirname(os.path.abspath(__file__))
    exe_dir = base_path

def run_fastapi_server():
    print("Starting Game Logic Server...")
    # Call the python server directly. Since the user might run the compiled exe, we just call the local server.py
    server_script = os.path.join(base_path, "server.py")
    
    if getattr(sys, 'frozen', False):
         # If frozen, we can't `python server.py`. We should just import and run it in a thread.
         import uvicorn
         from server import app
         # We'll run it in a daemon thread below instead of subprocess
         return None
    else:
         cmd = [sys.executable, "-m", "uvicorn", "server:app", "--host", "127.0.0.1", "--port", "8000"]
         return subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def start_fastapi_thread():
    import uvicorn
    from server import app
    uvicorn.run(app, host="127.0.0.1", port=8000, log_level="critical")

if __name__ == "__main__":
    print("========================================")
    print("  LLM INTERROGATION - GAME LAUNCHER ")
    print("========================================")
    
    api_process = None
    api_thread = None
    
    try:
        
        if getattr(sys, 'frozen', False):
            api_thread = threading.Thread(target=start_fastapi_thread, daemon=True)
            api_thread.start()
        else:
            api_process = run_fastapi_server()
            
        time.sleep(3) # Wait for FastAPI to bind safely
        
        print("\nStarting User Interface...")
        
        # We launch MS Edge (built into modern Windows) in "App Mode" 
        # This removes all tabs, address bars, and browser UI, making it a pure native window!
        edge_path = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
        url = "http://127.0.0.1:8000/"
        
        if os.path.exists(edge_path):
            # Open Edge as a native app window, strictly full screen via kiosk mode
            app_process = subprocess.Popen([edge_path, f"--kiosk", url, "--edge-kiosk-type=fullscreen"])
        else:
            # Fallback for systems without Edge (e.g., using default browser)
            import webbrowser
            webbrowser.open(url)
            print("[!] Microsoft Edge not found. Opened in default browser instead.")
            app_process = None
            
        print("\n[!] The Game is running. Close this console to shut down the background AI processors.")
        
        # Keep the main thread alive so background processes keep running
        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            print("\nShut down initiated...")
            
    except Exception as e:
        print(f"\nAn error occurred: {e}")
        input("Press Enter to exit...")
    finally:
        if api_process:
            api_process.terminate()
        print("Cleanup complete.")
        sys.exit(0)
