import os
import sys
import time
import zipfile
import urllib.request
import subprocess
import socket

# Paths
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_DIR = os.path.join(BASE_DIR, "db")
PG_DIR = os.path.join(DB_DIR, "pgsql")
DATA_DIR = os.path.join(DB_DIR, "data")
ZIP_PATH = os.path.join(DB_DIR, "postgresql.zip")

PG_DOWNLOAD_URL = "https://get.enterprisedb.com/postgresql/postgresql-16.3-1-windows-x64-binaries.zip"
PG_PORT = 5433  # Use custom port to avoid conflict with existing servers

def get_pg_bin(name):
    # On Windows, binaries end in .exe
    ext = ".exe" if sys.platform == "win32" else ""
    return os.path.join(PG_DIR, "bin", f"{name}{ext}")

def check_port_free(port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        return s.connect_ex(("127.0.0.1", port)) != 0

def download_and_extract():
    if not os.path.exists(DB_DIR):
        os.makedirs(DB_DIR)

    if not os.path.exists(PG_DIR):
        print("PostgreSQL binaries not found. Downloading...")
        if not os.path.exists(ZIP_PATH):
            print(f"Downloading from {PG_DOWNLOAD_URL}...")
            urllib.request.urlretrieve(PG_DOWNLOAD_URL, ZIP_PATH)
            print("Download completed.")
        
        print("Extracting binaries...")
        with zipfile.ZipFile(ZIP_PATH, 'r') as zip_ref:
            # The zip file extracts into a folder named "pgsql"
            zip_ref.extractall(DB_DIR)
        print("Extraction completed.")
        
        # Clean up the zip file to save space
        try:
            os.remove(ZIP_PATH)
        except Exception as e:
            print(f"Failed to remove zip: {e}")

def init_db():
    if not os.path.exists(DATA_DIR):
        print("Initializing database...")
        initdb_bin = get_pg_bin("initdb")
        # Trust local connections, allow postgres user
        cmd = [initdb_bin, "-D", DATA_DIR, "-U", "postgres", "--auth-local=trust", "--auth-host=trust"]
        subprocess.run(cmd, check=True)
        print("Database initialized.")

def start_db():
    download_and_extract()
    init_db()

    # Check if port is already running PostgreSQL
    if not check_port_free(PG_PORT):
        print(f"Port {PG_PORT} is already in use. Assuming PostgreSQL is running.")
        return

    print("Starting PostgreSQL server...")
    pg_ctl_bin = get_pg_bin("pg_ctl")
    cmd = [
        pg_ctl_bin,
        "-D", DATA_DIR,
        "-o", f"-p {PG_PORT}",
        "-l", os.path.join(DB_DIR, "pg.log"),
        "start"
    ]
    subprocess.run(cmd, check=True)
    print("PostgreSQL server started successfully.")

    # Wait for the database to accept connections
    time.sleep(2)

def stop_db():
    print("Stopping PostgreSQL server...")
    pg_ctl_bin = get_pg_bin("pg_ctl")
    if os.path.exists(DATA_DIR):
        cmd = [pg_ctl_bin, "-D", DATA_DIR, "stop"]
        subprocess.run(cmd)
        print("PostgreSQL server stopped.")

if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "stop":
        stop_db()
    else:
        start_db()
