from nexhem.db import migrate

if __name__ == "__main__":
    from dotenv import load_dotenv

    load_dotenv()
    migrate().dispose()
    print("NEXHEM schema v1 ready")
