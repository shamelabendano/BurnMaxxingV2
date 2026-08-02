from flask import Flask, request, jsonify
from flask_cors import CORS
from models import db, User, WorkoutSession, WorkoutLog
import db_setup
import os
import time

# Try to load .env file manually if it exists
env_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.env')
if os.path.exists(env_path):
    with open(env_path) as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith('#') and '=' in line:
                key, val = line.split('=', 1)
                os.environ[key.strip()] = val.strip()

app = Flask(__name__)
CORS(app)

# Database configuration (connecting to local portable PG on port 5433 or remote database)
db_url = os.environ.get(
    'DATABASE_URL', 
    'postgresql://postgres@localhost:5433/postgres'
)
# Supabase and other providers use postgres://, but SQLAlchemy requires postgresql://
if db_url.startswith("postgres://"):
    db_url = db_url.replace("postgres://", "postgresql://", 1)

# Remove pgbouncer query parameter which psycopg2 does not support
if "?pgbouncer=true" in db_url:
    db_url = db_url.replace("?pgbouncer=true", "")
elif "&pgbouncer=true" in db_url:
    db_url = db_url.replace("&pgbouncer=true", "")

# Safely print the DB url with password hidden to find parsing errors
try:
    if "@" in db_url and ":" in db_url:
        parts = db_url.split("@")
        prefix = parts[0]
        # Split username and password
        last_colon = prefix.rfind(":")
        if last_colon != -1:
            masked_url = prefix[:last_colon] + ":******@" + parts[1]
            print(f"DEBUG DB URL: {masked_url}", flush=True)
except Exception as e:
    print(f"DEBUG DB URL (failed to mask): {db_url[:15]}...", flush=True)

app.config['SQLALCHEMY_DATABASE_URI'] = db_url
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

db.init_app(app)

@app.before_request
def create_tables():
    # Ensure database is running and tables exist
    try:
        db.create_all()
    except Exception as e:
        # Only try starting the local database fallback if configuration points to localhost on 5433
        if "localhost:5433" in app.config['SQLALCHEMY_DATABASE_URI']:
            print(f"Local DB connection failed, attempting to start PostgreSQL: {e}")
            try:
                db_setup.start_db()
                db.create_all()
            except Exception as ex:
                print(f"Failed to start/connect to local DB: {ex}")
        else:
            print(f"Database connection failed: {e}")
            raise e

# Auth routes
@app.route('/api/register', methods=['POST'])
def register():
    data = request.json
    name = data.get('name')
    email = data.get('email')
    password = data.get('password')

    if not name or not email or not password:
        return jsonify({"error": "All fields are required"}), 400

    if User.query.filter_by(email=email).first():
        return jsonify({"error": "Email already registered"}), 400

    user = User(name=name, email=email)
    user.set_password(password)
    db.session.add(user)
    db.session.commit()

    return jsonify({"message": "Registration successful", "user": user.to_dict()}), 201

@app.route('/api/login', methods=['POST'])
def login():
    data = request.json
    email = data.get('email')
    password = data.get('password')

    if not email or not password:
        return jsonify({"error": "Email and password are required"}), 400

    user = User.query.filter_by(email=email).first()
    if not user or not user.check_password(password):
        return jsonify({"error": "Invalid email or password"}), 401

    return jsonify({"message": "Login successful", "user": user.to_dict()}), 200

TEMPLATES = {
    "CHEST AND ABS": [
        {"weight": 315, "unit": "lbs", "exercise_name": "Bench Press", "grip_style": "Flat / Pronated Grip", "is_completed": True},
        {"weight": 225, "unit": "lbs", "exercise_name": "Bench Press", "grip_style": "Flat / Neutral", "is_completed": True},
        {"weight": 17.5, "unit": "kg", "exercise_name": "Dumbbell Curl", "grip_style": "Pronated Grip", "is_completed": False},
        {"weight": 17.5, "unit": "kg", "exercise_name": "Hammer Curl", "grip_style": "Neutral Grip", "is_completed": False},
        {"weight": 60, "unit": "kg", "exercise_name": "Ab Curl", "grip_style": "Cable / Leaning", "is_completed": False}
    ],
    "LEG DAY": [
        {"weight": 225, "unit": "lbs", "exercise_name": "Squat", "grip_style": "Barbell / Back Squat", "is_completed": True},
        {"weight": 135, "unit": "lbs", "exercise_name": "Leg Press", "grip_style": "Machine / Neutral", "is_completed": True},
        {"weight": 70, "unit": "kg", "exercise_name": "Leg Extension", "grip_style": "Machine / Seated", "is_completed": False},
        {"weight": 50, "unit": "kg", "exercise_name": "Leg Curl", "grip_style": "Machine / Lying", "is_completed": False}
    ],
    "ARM DAY": [
        {"weight": 45, "unit": "lbs", "exercise_name": "Bicep Curl", "grip_style": "Barbell / Standing", "is_completed": True},
        {"weight": 30, "unit": "lbs", "exercise_name": "Tricep Pushdown", "grip_style": "Cable / Rope", "is_completed": True},
        {"weight": 15, "unit": "kg", "exercise_name": "Hammer Curl", "grip_style": "Dumbbell / Standing", "is_completed": False},
        {"weight": 20, "unit": "kg", "exercise_name": "Overhead Extension", "grip_style": "Dumbbell / Seated", "is_completed": False}
    ]
}

# Get active session
@app.route('/api/workout/active', methods=['GET'])
def get_active_session():
    user_id = request.args.get('user_id', type=int)
    if not user_id:
        return jsonify({"error": "user_id is required"}), 400

    session = WorkoutSession.query.filter_by(user_id=user_id, is_completed=False).first()
    if not session:
        return jsonify({"active": False}), 200

    return jsonify(session.to_dict())

# Get unique routine titles for the user with date (dd/mm/yy)
@app.route('/api/workout/routines', methods=['GET'])
def get_user_routines():
    user_id = request.args.get('user_id', type=int)
    if not user_id:
        return jsonify({"error": "user_id is required"}), 400

    # Retrieve sessions ordered by date descending so we can grab the latest date for each title
    sessions = WorkoutSession.query.filter_by(user_id=user_id).order_by(WorkoutSession.date.desc()).all()
    
    seen_titles = set()
    routines_data = []
    for s in sessions:
        if s.title not in seen_titles:
            seen_titles.add(s.title)
            formatted_date = s.date.strftime("%d/%m/%y")
            routines_data.append({
                "title": s.title,
                "date": formatted_date
            })

    return jsonify(routines_data)

# Start a new workout session
@app.route('/api/workout/start', methods=['POST'])
def start_workout():
    data = request.json
    user_id = data.get('user_id')
    template = data.get('template', 'CHEST AND ABS').upper()
    if not user_id:
        return jsonify({"error": "user_id is required"}), 400

    # Automatically clear any existing active sessions so they don't block starting the new workout
    active_sessions = WorkoutSession.query.filter_by(user_id=user_id, is_completed=False).all()
    for s in active_sessions:
        db.session.delete(s)
    db.session.commit()

    # Auto-calculate gym day number based on how many sessions the user has started
    gym_day_num = WorkoutSession.query.filter_by(user_id=user_id).count() + 1

    session = WorkoutSession(user_id=user_id, title=template, gym_day_num=gym_day_num, duration="1:00:00")
    db.session.add(session)
    db.session.commit()
    
    # Add default seed logs
    if template in TEMPLATES:
        default_logs = []
        for idx, item in enumerate(TEMPLATES[template]):
            default_logs.append(WorkoutLog(
                session_id=session.id,
                weight=item["weight"],
                unit=item["unit"],
                exercise_name=item["exercise_name"],
                grip_style=item["grip_style"],
                is_completed=item["is_completed"],
                order_index=idx
            ))
        db.session.add_all(default_logs)
        db.session.commit()
    else:
        # Check if the user has a previous completed session of this custom routine template
        last_session = WorkoutSession.query.filter_by(user_id=user_id, title=template, is_completed=True)\
                                     .order_by(WorkoutSession.date.desc()).first()
        if last_session:
            default_logs = []
            for idx, item in enumerate(last_session.logs):
                default_logs.append(WorkoutLog(
                    session_id=session.id,
                    weight=item.weight,
                    unit=item.unit,
                    exercise_name=item.exercise_name,
                    grip_style=item.grip_style,
                    is_completed=False,  # Reset completion check for new session
                    order_index=item.order_index if item.order_index is not None else idx
                ))
            db.session.add_all(default_logs)
            db.session.commit()

    return jsonify(session.to_dict()), 201

# Update Workout Session (specifically for manual Gym Day number or duration edits)
@app.route('/api/workout/session/<int:session_id>', methods=['PUT'])
def update_workout_session(session_id):
    session = WorkoutSession.query.get(session_id)
    if not session:
        return jsonify({"error": "Session not found"}), 404

    data = request.json
    if 'gym_day_num' in data:
        session.gym_day_num = int(data['gym_day_num'])
    if 'is_completed' in data:
        session.is_completed = bool(data['is_completed'])
    if 'duration' in data:
        session.duration = data['duration']

    db.session.commit()
    return jsonify(session.to_dict())

# Add Workout Log (Create)
@app.route('/api/workout/logs', methods=['POST'])
def add_workout_log():
    data = request.json
    session_id = data.get('session_id')
    weight = data.get('weight')
    unit = data.get('unit', 'kg')
    exercise_name = data.get('exercise_name')
    grip_style = data.get('grip_style', '')
    is_completed = data.get('is_completed', False)

    if not session_id or weight is None or not exercise_name:
        return jsonify({"error": "Missing required fields"}), 400

    # Get max order index
    max_order = db.session.query(db.func.max(WorkoutLog.order_index)).filter_by(session_id=session_id).scalar() or 0

    log = WorkoutLog(
        session_id=session_id,
        weight=float(weight),
        unit=unit,
        exercise_name=exercise_name,
        grip_style=grip_style,
        is_completed=is_completed,
        order_index=max_order + 1
    )
    db.session.add(log)
    db.session.commit()

    return jsonify(log.to_dict()), 201

# Update Workout Log (Update)
@app.route('/api/workout/logs/<int:log_id>', methods=['PUT'])
def update_workout_log(log_id):
    log = WorkoutLog.query.get(log_id)
    if not log:
        return jsonify({"error": "Log not found"}), 404

    data = request.json
    if 'weight' in data:
        log.weight = float(data['weight'])
    if 'unit' in data:
        log.unit = data['unit']
    if 'exercise_name' in data:
        log.exercise_name = data['exercise_name']
    if 'grip_style' in data:
        log.grip_style = data['grip_style']
    if 'is_completed' in data:
        log.is_completed = data['is_completed']

    db.session.commit()
    return jsonify(log.to_dict())

# Delete Workout Log (Delete)
@app.route('/api/workout/logs/<int:log_id>', methods=['DELETE'])
def delete_workout_log(log_id):
    log = WorkoutLog.query.get(log_id)
    if not log:
        return jsonify({"error": "Log not found"}), 404

    db.session.delete(log)
    db.session.commit()
    return jsonify({"message": "Log deleted successfully"})

# Reset active session
@app.route('/api/workout/reset', methods=['POST'])
def reset_workout():
    data = request.json
    user_id = data.get('user_id')
    if not user_id:
        return jsonify({"error": "user_id is required"}), 400

    # Delete existing active sessions (so user goes back to choosing/creating blank workouts)
    active_sessions = WorkoutSession.query.filter_by(user_id=user_id, is_completed=False).all()
    for s in active_sessions:
        db.session.delete(s)
    db.session.commit()

    return jsonify({"message": "Active session cleared successfully"})

@app.errorhandler(Exception)
def handle_exception(e):
    from werkzeug.exceptions import HTTPException
    if isinstance(e, HTTPException):
        return e
    import traceback
    return jsonify({
        "error": str(e),
        "traceback": traceback.format_exc()
    }), 500

if __name__ == '__main__':
    # Make sure local DB starts only if database URI points to local database
    if "localhost:5433" in app.config['SQLALCHEMY_DATABASE_URI']:
        db_setup.start_db()
    app.run(debug=True, port=5000)
