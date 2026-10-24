import { Link, useNavigate } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";

const NotAuthorized = () => {
  const navigate = useNavigate();
  const [countdown, setCountdown] = useState(10);

  useEffect(() => {
    // Decrease counter every second
    const interval = setInterval(() => {
      setCountdown((prev) => prev - 1);
    }, 1000);

    // Redirect when countdown reaches 0
    const timer = setTimeout(() => {
      navigate("/");
    }, 10000);

    return () => {
      clearInterval(interval);
      clearTimeout(timer);
    };
  }, [navigate]);

  return (
    <div className="flex flex-col items-center justify-center h-screen bg-[#0e0e0e] text-white px-4">
      <ShieldAlert size={60} className="text-red-500 mb-4" />

      <h1 className="text-4xl font-bold mb-2">403 - Not Authorized</h1>

      <p className="text-gray-400 text-lg max-w-md text-center mb-2">
        You don’t have permission to access this page.  
        If you believe this is an error, please contact your administrator.
      </p>

      <p className="text-gray-500 text-md mb-6">
        Redirecting to home in <span className="text-red-400">{countdown}</span> seconds...
      </p>

      <Link
        to="/"
        className="px-6 py-3 bg-red-600 hover:bg-red-700 rounded-lg text-white font-semibold transition"
      >
        Go Back Home
      </Link>
    </div>
  );
};

export default NotAuthorized;
