import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import Layout, { RequireAuth } from "./components/Layout";
import { ButtonLink, Spinner } from "./components/ui";
import Home from "./pages/Home";

// Code-split everything except the homepage
const NewsList = lazy(() => import("./pages/News").then((m) => ({ default: m.NewsList })));
const NewsDetail = lazy(() => import("./pages/News").then((m) => ({ default: m.NewsDetail })));
const Academics = lazy(() => import("./pages/Academics").then((m) => ({ default: m.Academics })));
const CollegeDetail = lazy(() => import("./pages/Academics").then((m) => ({ default: m.CollegeDetail })));
const About = lazy(() => import("./pages/Info").then((m) => ({ default: m.About })));
const Admissions = lazy(() => import("./pages/Info").then((m) => ({ default: m.Admissions })));
const Campuses = lazy(() => import("./pages/Info").then((m) => ({ default: m.Campuses })));
const Calendar = lazy(() => import("./pages/Info").then((m) => ({ default: m.Calendar })));
const Opportunities = lazy(() => import("./pages/Info").then((m) => ({ default: m.Opportunities })));
const Faqs = lazy(() => import("./pages/Faqs"));
const Offices = lazy(() => import("./pages/Contact").then((m) => ({ default: m.Offices })));
const Contact = lazy(() => import("./pages/Contact").then((m) => ({ default: m.Contact })));
const Search = lazy(() => import("./pages/Search"));
const Login = lazy(() => import("./pages/Auth").then((m) => ({ default: m.Login })));
const Register = lazy(() => import("./pages/Auth").then((m) => ({ default: m.Register })));
const Enroll = lazy(() => import("./pages/Enroll"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Registrar = lazy(() => import("./pages/Registrar"));

function NotFound() {
  return (
    <div className="container-page py-24 text-center">
      <p className="eyebrow">Error 404</p>
      <h1 className="mt-3 text-4xl">We couldn't find that page</h1>
      <p className="mt-3 text-ink-soft">It may have moved. Try searching, or ask the help desk chat in the corner.</p>
      <div className="mt-8 flex justify-center gap-3">
        <ButtonLink to="/">Go home</ButtonLink>
        <ButtonLink to="/search" variant="secondary">
          Search
        </ButtonLink>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="news" element={<NewsList />} />
          <Route path="news/:slug" element={<NewsDetail />} />
          <Route path="academics" element={<Academics />} />
          <Route path="academics/:slug" element={<CollegeDetail />} />
          <Route path="about" element={<About />} />
          <Route path="admissions" element={<Admissions />} />
          <Route path="campuses" element={<Campuses />} />
          <Route path="calendar" element={<Calendar />} />
          <Route path="opportunities" element={<Opportunities />} />
          <Route path="faqs" element={<Faqs />} />
          <Route path="offices" element={<Offices />} />
          <Route path="contact" element={<Contact />} />
          <Route path="search" element={<Search />} />
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="enroll" element={<RequireAuth><Enroll /></RequireAuth>} />
          <Route path="dashboard" element={<RequireAuth><Dashboard /></RequireAuth>} />
          <Route path="registrar" element={<RequireAuth registrar><Registrar /></RequireAuth>} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
