import { Routes, Route, Navigate, Link } from 'react-router-dom'
import { currentUser } from './api'
import Login from './pages/m1-auth/Login'
import MyRegistrations from './pages/m1-auth/MyRegistrations'
import Catalogue from './pages/m2-catalogue/Catalogue'
import EventDetail from './pages/m3-register/EventDetail'
import Dashboard from './pages/m4-organiser/Dashboard'
import CheckIn from './pages/m5-checkin/CheckIn'
import FestBot from './pages/m5-checkin/FestBot'

function Only({ role, children }) {
  return currentUser()?.role === role ? children : <Navigate to="/" replace />
}
const participant = (page) => <Only role="participant">{page}</Only>
const organiser = (page) => <Only role="organiser">{page}</Only>

export default function App() {
  const role = currentUser()?.role
  return (
    <>
      <nav>
        <Link to="/">Switch user</Link>
        {role === 'participant' && <><Link to="/events">Events</Link><Link to="/my">My tickets</Link><Link to="/festbot">FestBot</Link></>}
        {role === 'organiser' && <><Link to="/dashboard">Dashboard</Link><Link to="/checkin">Check-in</Link></>}
      </nav>
      <main>
        <Routes>
          <Route path="/" element={<Login />} />
          <Route path="/my" element={participant(<MyRegistrations />)} />
          <Route path="/events" element={participant(<Catalogue />)} />
          <Route path="/events/:id" element={participant(<EventDetail />)} />
          <Route path="/festbot" element={participant(<FestBot />)} />
          <Route path="/dashboard" element={organiser(<Dashboard />)} />
          <Route path="/checkin" element={organiser(<CheckIn />)} />
        </Routes>
      </main>
    </>
  )
}
