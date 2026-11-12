import { useEffect, useState } from "react";
import API from "@/api/axiosInstance";

// The partner's active sales people, loaded once per screen
export const useSalesPeople = (reloadKey = 0) => {
  const [people, setPeople] = useState([]);
  useEffect(() => {
    let cancelled = false;
    API.get("/api/sales-people")
      .then(({ data }) => !cancelled && setPeople(data.salesPeople || []))
      .catch(() => !cancelled && setPeople([]));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);
  return people;
};
