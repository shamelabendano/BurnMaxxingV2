from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import generate_password_hash, check_password_hash
import datetime

db = SQLAlchemy()

class User(db.Model):
    __tablename__ = 'users'
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password_hash = db.Column(db.String(256), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.datetime.utcnow)

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email
        }

class WorkoutSession(db.Model):
    __tablename__ = 'workout_sessions'
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    title = db.Column(db.String(100), default="CHEST AND ABS")
    date = db.Column(db.DateTime, default=datetime.datetime.utcnow)
    duration = db.Column(db.String(20), default="1:00:00")
    gym_day_num = db.Column(db.Integer, default=4)
    is_completed = db.Column(db.Boolean, default=False)
    
    # Relationship
    logs = db.relationship('WorkoutLog', backref='session', lazy=True, cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "title": self.title,
            "date": self.date.isoformat(),
            "duration": self.duration,
            "gym_day_num": self.gym_day_num,
            "is_completed": self.is_completed,
            "logs": [log.to_dict() for log in self.logs]
        }

class WorkoutLog(db.Model):
    __tablename__ = 'workout_logs'
    id = db.Column(db.Integer, primary_key=True)
    session_id = db.Column(db.Integer, db.ForeignKey('workout_sessions.id', ondelete='CASCADE'), nullable=False)
    weight = db.Column(db.Float, nullable=False)
    unit = db.Column(db.String(10), default="kg") # "kg" or "lbs"
    exercise_name = db.Column(db.String(100), nullable=False)
    grip_style = db.Column(db.String(100), nullable=True) # e.g. "Flat Pronated Grip", "Neutral Grip"
    is_completed = db.Column(db.Boolean, default=False)
    order_index = db.Column(db.Integer, default=0)

    def to_dict(self):
        return {
            "id": self.id,
            "session_id": self.session_id,
            "weight": self.weight,
            "unit": self.unit,
            "exercise_name": self.exercise_name,
            "grip_style": self.grip_style,
            "is_completed": self.is_completed,
            "order_index": self.order_index
        }
