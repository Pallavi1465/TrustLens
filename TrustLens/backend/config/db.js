import mongoose from 'mongoose';

let status = 'not configured';

// Connects to MongoDB Atlas when MONGODB_URI is set. The app keeps working without it.
export async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.log('MongoDB: MONGODB_URI not set - using in-memory history (cleared on restart).');
    return;
  }
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
    status = 'connected';
    console.log('MongoDB: connected');
  } catch (err) {
    status = 'error';
    console.error('MongoDB: connection failed -', err.message);
    console.error('MongoDB: falling back to in-memory history.');
  }
}

export function getDBStatus() {
  if (status === 'connected' && mongoose.connection.readyState !== 1) return 'disconnected';
  return status;
}

export function isDBConnected() {
  return mongoose.connection.readyState === 1;
}
