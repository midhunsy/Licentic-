import { useEffect, useState } from "react";
import API from "@/api/axiosInstance";
import { Users, Database, Cpu, CheckCircle, IndianRupee, X } from "lucide-react";

export default function PricingPage() {
  const [licenses, setLicenses] = useState([]);
  const [purchaseData, setPurchaseData] = useState(null); // modal data
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    const fetchLicenses = async () => {
      const res = await API.get(
        `api/license/licenses-by-product/69312cd549aedb21c9295779 `
      );
      setLicenses(res.data.licenses || []);
    };
    fetchLicenses();
  }, []);


  const buyLicense = async (licenseId) => {
    try {
      const res = await API.get(`api/license/buy/${licenseId}`);

      setPurchaseData(res.data.license); // full license object
      setShowModal(true);
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <div className="min-h-screen w-full bg-gray-50 py-16 px-6">
      <h1 className="text-4xl font-bold text-center text-gray-900 mb-14">
        Choose Your Plan
      </h1>

      {/* PRICING CARDS */}
      <div className="grid md:grid-cols-3 gap-10 max-w-6xl mx-auto">
        {licenses.map((license) => {
          const type = license.licenseTypeId;
          return (
            <div
              key={license._id}
              className="bg-white/90 backdrop-blur-lg border shadow-lg rounded-2xl p-8 hover:shadow-2xl hover:scale-[1.02] transition-all duration-300"
            >
              <h2 className="text-2xl font-bold text-gray-900 mb-2">
                {type.name}
              </h2>

              {/* PRICE */}
              <div className="flex items-center gap-2 mb-4">
                <IndianRupee className="w-6 h-6 text-green-600" />
                <span className="text-3xl font-semibold text-gray-900">
                  {type.price.amount}
                </span>
                <span className="text-gray-500">/ {type.price.billingPeriod}</span>
              </div>

              {/* VALIDITY */}
              <p className="text-gray-500 mb-6">
                Valid for <b>{type.validityDays}</b> days
              </p>

              {/* METRICS */}
              <div className="space-y-3 mb-6">
                <div className="flex items-center gap-3">
                  <Users className="w-5 h-5 text-blue-600" />
                  <span className="text-gray-800">
                    {type.metrics.users} Users
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <Database className="w-5 h-5 text-orange-600" />
                  <span className="text-gray-800">
                    {type.metrics.storageGB} GB Storage
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <Cpu className="w-5 h-5 text-purple-600" />
                  <span className="text-gray-800">
                    {type.metrics.apiCalls.toLocaleString()} API Calls
                  </span>
                </div>
              </div>

              {/* FEATURES */}
              <ul className="mb-6 space-y-2">
                {type.features.map((feature, index) => (
                  <li key={index} className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-green-600" />
                    <span className="text-gray-700">{feature}</span>
                  </li>
                ))}
              </ul>

              {/* BUY BUTTON */}
              <button
                onClick={() => buyLicense(license._id)}
                className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold hover:bg-blue-700 transition"
              >
                Buy {type.name}
              </button>
            </div>
          );
        })}
      </div>

      {/* MODAL */}
      {showModal && purchaseData && (
        <div
          className="fixed inset-0 bg-black/50 flex justify-center items-center px-4 z-50"
          onClick={() => setShowModal(false)}
        >
          <div
            className="bg-white rounded-2xl p-8 max-w-lg w-full shadow-xl animate-fadeIn relative"
            onClick={(e) => e.stopPropagation()}
          >
            {/* CLOSE BUTTON */}
            <button
              className="absolute top-4 right-4 text-gray-500 hover:text-black"
              onClick={() => setShowModal(false)}
            >
              <X className="w-5 h-5" />
            </button>

            <h2 className="text-2xl font-bold text-center mb-4 text-green-600">
              Purchase Successful 🎉
            </h2>

            <p className="text-center text-gray-600 mb-6">
              Your license has been activated.
            </p>

            {/* DETAILS */}
            <div className="space-y-3 text-gray-800">
              <p>
                <b>Product:</b> {purchaseData.productId.name}
              </p>
              <p>
                <b>Plan:</b> {purchaseData.licenseTypeId.name}
              </p>
              <p>
                <b>Price:</b> ₹ {purchaseData.licenseTypeId.price.amount} /{" "}
                {purchaseData.licenseTypeId.price.billingPeriod}
              </p>
              <p>
                <b>Validity:</b> {purchaseData.licenseTypeId.validityDays} days
              </p>

              <p className="mt-4 font-semibold">Features:</p>
              <ul className="list-disc ml-6 text-gray-700">
                {purchaseData.licenseTypeId.features.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>

            <button
              onClick={() => setShowModal(false)}
              className="mt-6 w-full bg-blue-600 text-white py-3 rounded-xl font-semibold hover:bg-blue-700 transition"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
