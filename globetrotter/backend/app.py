from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from flask_login import LoginManager, login_user, logout_user, login_required, current_user
from werkzeug.security import generate_password_hash, check_password_hash
from datetime import datetime, timedelta
import json
import os

from database import db, User, Trip, Stop, City, Activity, StopActivity, TripShare
from config import Config

app = Flask(__name__)
app.config.from_object(Config)
CORS(app, supports_credentials=True)

db.init_app(app)

login_manager = LoginManager()
login_manager.init_app(app)

@login_manager.user_loader
def load_user(user_id):
    return User.query.get(int(user_id))

# Initialize database
with app.app_context():
    db.create_all()
    # Seed sample data if empty
    if City.query.count() == 0:
        seed_sample_data()

def seed_sample_data():
    """Seed database with sample cities and activities"""
    sample_cities = [
        City(name="Paris", country="France", cost_index=1.5, popularity_score=95),
        City(name="Tokyo", country="Japan", cost_index=1.8, popularity_score=90),
        City(name="New York", country="USA", cost_index=2.0, popularity_score=92),
        City(name="Bali", country="Indonesia", cost_index=0.8, popularity_score=88),
        City(name="London", country="UK", cost_index=1.7, popularity_score=93),
    ]
    
    for city in sample_cities:
        db.session.add(city)
    
    db.session.commit()

# ============ AUTH ROUTES ============
@app.route('/api/register', methods=['POST'])
def register():
    data = request.get_json()
    
    if User.query.filter_by(email=data['email']).first():
        return jsonify({'error': 'Email already registered'}), 400
    
    user = User(
        email=data['email'],
        password_hash=generate_password_hash(data['password']),
        name=data.get('name', '')
    )
    
    db.session.add(user)
    db.session.commit()
    
    return jsonify({'message': 'User created successfully', 'user_id': user.id}), 201

@app.route('/api/login', methods=['POST'])
def login():
    data = request.get_json()
    user = User.query.filter_by(email=data['email']).first()
    
    if user and check_password_hash(user.password_hash, data['password']):
        login_user(user)
        return jsonify({
            'message': 'Login successful',
            'user': {
                'id': user.id,
                'email': user.email,
                'name': user.name
            }
        }), 200
    
    return jsonify({'error': 'Invalid credentials'}), 401

@app.route('/api/logout', methods=['POST'])
@login_required
def logout():
    logout_user()
    return jsonify({'message': 'Logged out successfully'}), 200

# ============ TRIP ROUTES ============
@app.route('/api/trips', methods=['GET'])
@login_required
def get_trips():
    trips = Trip.query.filter_by(user_id=current_user.id).all()
    return jsonify([{
        'id': trip.id,
        'name': trip.name,
        'start_date': trip.start_date.isoformat(),
        'end_date': trip.end_date.isoformat(),
        'description': trip.description,
        'total_budget': trip.total_budget,
        'stop_count': len(trip.stops)
    } for trip in trips])

@app.route('/api/trips', methods=['POST'])
@login_required
def create_trip():
    data = request.get_json()
    
    trip = Trip(
        user_id=current_user.id,
        name=data['name'],
        description=data.get('description', ''),
        start_date=datetime.strptime(data['start_date'], '%Y-%m-%d').date(),
        end_date=datetime.strptime(data['end_date'], '%Y-%m-%d').date(),
        total_budget=data.get('total_budget', 0)
    )
    
    db.session.add(trip)
    db.session.commit()
    
    return jsonify({'message': 'Trip created', 'trip_id': trip.id}), 201

@app.route('/api/trips/<int:trip_id>', methods=['GET'])
@login_required
def get_trip(trip_id):
    trip = Trip.query.get_or_404(trip_id)
    
    if trip.user_id != current_user.id and not trip.is_public:
        return jsonify({'error': 'Unauthorized'}), 403
    
    return jsonify({
        'id': trip.id,
        'name': trip.name,
        'description': trip.description,
        'start_date': trip.start_date.isoformat(),
        'end_date': trip.end_date.isoformat(),
        'total_budget': trip.total_budget,
        'is_public': trip.is_public,
        'stops': [{
            'id': stop.id,
            'city': {
                'id': stop.city.id,
                'name': stop.city.name,
                'country': stop.city.country
            },
            'arrival_date': stop.arrival_date.isoformat(),
            'departure_date': stop.departure_date.isoformat(),
            'activities': [{
                'id': sa.id,
                'name': sa.activity.name,
                'description': sa.activity.description,
                'category': sa.activity.category,
                'estimated_cost': sa.actual_cost or sa.activity.estimated_cost
            } for sa in stop.activities]
        } for stop in trip.stops]
    })

# ============ CITY & ACTIVITY SEARCH ============
@app.route('/api/cities/search', methods=['GET'])
def search_cities():
    query = request.args.get('q', '')
    page = request.args.get('page', 1, type=int)
    per_page = 20
    
    if query:
        cities = City.query.filter(
            (City.name.ilike(f'%{query}%')) | 
            (City.country.ilike(f'%{query}%'))
        ).paginate(page=page, per_page=per_page)
    else:
        cities = City.query.order_by(City.popularity_score.desc()).paginate(page=page, per_page=per_page)
    
    return jsonify({
        'cities': [{
            'id': city.id,
            'name': city.name,
            'country': city.country,
            'cost_index': city.cost_index,
            'popularity_score': city.popularity_score
        } for city in cities.items],
        'total': cities.total,
        'page': cities.page,
        'per_page': cities.per_page
    })

@app.route('/api/activities', methods=['GET'])
def get_activities():
    city_id = request.args.get('city_id')
    category = request.args.get('category')
    
    query = Activity.query
    
    if city_id:
        query = query.filter_by(city_id=city_id)
    if category:
        query = query.filter_by(category=category)
    
    activities = query.limit(50).all()
    
    return jsonify([{
        'id': activity.id,
        'name': activity.name,
        'description': activity.description,
        'category': activity.category,
        'estimated_cost': activity.estimated_cost,
        'estimated_duration': activity.estimated_duration
    } for activity in activities])

# ============ ITINERARY BUILDER ============
@app.route('/api/trips/<int:trip_id>/stops', methods=['POST'])
@login_required
def add_stop(trip_id):
    trip = Trip.query.get_or_404(trip_id)
    
    if trip.user_id != current_user.id:
        return jsonify({'error': 'Unauthorized'}), 403
    
    data = request.get_json()
    
    stop = Stop(
        trip_id=trip_id,
        city_id=data['city_id'],
        arrival_date=datetime.strptime(data['arrival_date'], '%Y-%m-%d').date(),
        departure_date=datetime.strptime(data['departure_date'], '%Y-%m-%d').date(),
        accommodation_budget=data.get('accommodation_budget', 0),
        transport_budget=data.get('transport_budget', 0)
    )
    
    db.session.add(stop)
    db.session.commit()
    
    return jsonify({'message': 'Stop added', 'stop_id': stop.id}), 201

@app.route('/api/stops/<int:stop_id>/activities', methods=['POST'])
@login_required
def add_activity_to_stop(stop_id):
    stop = Stop.query.get_or_404(stop_id)
    
    if stop.trip.user_id != current_user.id:
        return jsonify({'error': 'Unauthorized'}), 403
    
    data = request.get_json()
    
    stop_activity = StopActivity(
        stop_id=stop_id,
        activity_id=data['activity_id'],
        scheduled_date=datetime.strptime(data['scheduled_date'], '%Y-%m-%d').date(),
        start_time=datetime.strptime(data['start_time'], '%H:%M').time() if data.get('start_time') else None,
        end_time=datetime.strptime(data['end_time'], '%H:%M').time() if data.get('end_time') else None,
        actual_cost=data.get('actual_cost'),
        notes=data.get('notes', '')
    )
    
    db.session.add(stop_activity)
    db.session.commit()
    
    return jsonify({'message': 'Activity added to stop'}), 201

# ============ BUDGET CALCULATION ============
@app.route('/api/trips/<int:trip_id>/budget', methods=['GET'])
@login_required
def get_trip_budget(trip_id):
    trip = Trip.query.get_or_404(trip_id)
    
    if trip.user_id != current_user.id:
        return jsonify({'error': 'Unauthorized'}), 403
    
    budget_breakdown = {
        'total_estimated': 0,
        'accommodation': 0,
        'transport': 0,
        'activities': 0,
        'meals': 0,
        'other': 0,
        'daily_average': 0,
        'days': (trip.end_date - trip.start_date).days
    }
    
    for stop in trip.stops:
        budget_breakdown['accommodation'] += stop.accommodation_budget
        budget_breakdown['transport'] += stop.transport_budget
        
        for stop_activity in stop.activities:
            budget_breakdown['activities'] += stop_activity.actual_cost or stop_activity.activity.estimated_cost
    
    # Calculate meals based on days and city cost index
    for stop in trip.stops:
        days_in_stop = (stop.departure_date - stop.arrival_date).days
        budget_breakdown['meals'] += days_in_stop * 50 * stop.city.cost_index
    
    budget_breakdown['total_estimated'] = sum([
        budget_breakdown['accommodation'],
        budget_breakdown['transport'],
        budget_breakdown['activities'],
        budget_breakdown['meals']
    ])
    
    if budget_breakdown['days'] > 0:
        budget_breakdown['daily_average'] = budget_breakdown['total_estimated'] / budget_breakdown['days']
    
    return jsonify(budget_breakdown)

# ============ SHARE TRIP ============
@app.route('/api/trips/<int:trip_id>/share', methods=['POST'])
@login_required
def share_trip(trip_id):
    trip = Trip.query.get_or_404(trip_id)
    
    if trip.user_id != current_user.id:
        return jsonify({'error': 'Unauthorized'}), 403
    
    import secrets
    share_code = secrets.token_urlsafe(16)
    
    trip_share = TripShare(
        trip_id=trip_id,
        share_code=share_code,
        created_by=current_user.id,
        expires_at=datetime.utcnow() + timedelta(days=30)
    )
    
    trip.is_public = True
    db.session.add(trip_share)
    db.session.commit()
    
    return jsonify({
        'share_url': f'/shared/{share_code}',
        'share_code': share_code
    })

@app.route('/api/shared/<share_code>', methods=['GET'])
def get_shared_trip(share_code):
    trip_share = TripShare.query.filter_by(share_code=share_code).first_or_404()
    trip_share.view_count += 1
    db.session.commit()
    
    return get_trip(trip_share.trip_id)

if __name__ == '__main__':
    app.run(debug=True, port=5000)