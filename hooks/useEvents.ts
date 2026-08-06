import { useState, useEffect } from "react";
import {
  ref,
  onValue,
  off,
  push,
  set,
  remove,
  update,
} from "firebase/database";
import { db } from "../firebaseConfig";
import { EventItem } from "../constants/Types";

export const useEvents = () => {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const eventsRef = ref(db, "/events");

    const listener = onValue(eventsRef, (snapshot) => {
      try {
        const data = snapshot.val();
        let eventsList: EventItem[] = [];

        if (data) {
          eventsList = Object.keys(data).map((key) => ({
            ...data[key],
            id: key,
          }));
        }

        setEvents(eventsList);
        setError(null);
      } catch (err) {
        console.error("Erro ao carregar eventos:", err);
        setError("Erro ao carregar eventos");
      } finally {
        setLoading(false);
      }
    });

    return () => {
      off(eventsRef, "value", listener);
    };
  }, []);

  const addEvent = async (
    event: Omit<EventItem, "id" | "createdAt" | "updatedAt">
  ): Promise<boolean> => {
    try {
      const now = new Date().toISOString();
      const newRef = push(ref(db, "/events"));
      await set(newRef, {
        ...event,
        id: newRef.key,
        createdAt: now,
        updatedAt: now,
      });
      return true;
    } catch (err) {
      console.error("Erro ao adicionar evento:", err);
      return false;
    }
  };

  const updateEvent = async (
    id: string,
    event: Partial<Record<keyof EventItem, unknown>>
  ): Promise<boolean> => {
    try {
      await update(ref(db, `/events/${id}`), {
        ...event,
        updatedAt: new Date().toISOString(),
      });
      return true;
    } catch (err) {
      console.error("Erro ao atualizar evento:", err);
      return false;
    }
  };

  const deleteEvent = async (id: string): Promise<boolean> => {
    try {
      await remove(ref(db, `/events/${id}`));
      return true;
    } catch (err) {
      console.error("Erro ao apagar evento:", err);
      return false;
    }
  };

  return {
    events,
    loading,
    error,
    addEvent,
    updateEvent,
    deleteEvent,
  };
};
