import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useCallback,
} from "react";
import api, { authAPI, setTokens, clearTokens } from "../services/api";
import toast from "react-hot-toast";

export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  // Helper pour choisir le bon stockage
  const getStorage = () => {
    return localStorage.getItem("accessToken") ? localStorage : sessionStorage;
  };

  // Logout functions (defined before useEffect)
  const handleLogout = useCallback(() => {
    clearTokens();
    setUser(null);
    setToken(null);
    setError(null);

    [localStorage, sessionStorage].forEach((storage) => {
      storage.removeItem("accessToken");
      storage.removeItem("refreshToken");
      storage.removeItem("user");
    });
  }, []);

  // Initialisation auth
  useEffect(() => {
    const initializeAuth = async () => {
      setIsLoading(true);

      try {
        let storageUsed = null;
        let storedToken = null;
        let storedRefreshToken = null;
        let storedUser = null;

        // Chercher dans localStorage puis sessionStorage
        [localStorage, sessionStorage].some(storage => {
          const t = storage.getItem("accessToken");
          const r = storage.getItem("refreshToken");
          const u = storage.getItem("user");

          if (t && r && u) {
            storedToken = t;
            storedRefreshToken = r;
            storedUser = u;
            storageUsed = storage;
            return true;
          }

          return false;
        });

        // Aucun token trouvé → fini
        if (!storedToken || !storedRefreshToken || !storedUser) {
          setIsLoading(false);
          return;
        }

        // Charger les tokens UNE SEULE FOIS
        setTokens(storedToken, storedRefreshToken);
        setToken(storedToken);

        const parsedUser = JSON.parse(storedUser);
        setUser(parsedUser);

        // Vérifier le user (auth/me)
        try {
          const response = await authAPI.me();
          setUser(response.data);
          storageUsed.setItem("user", JSON.stringify(response.data));
        } catch (err) {
          console.warn("auth/me failed → logging out");
          handleLogout();
        }

      } catch (err) {
        console.error("InitializeAuth error:", err);
        handleLogout();
      }

      setIsLoading(false);
    };

    initializeAuth();
  }, [handleLogout]);

  // Login
  const login = useCallback(
    async (username, password, rememberMe = false) => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await authAPI.login({ username, password });

        if (!response.data.access || !response.data.refresh) {
          throw new Error("Tokens not received");
        }

        const tokens = {
          access: response.data.access,
          refresh: response.data.refresh,
        };

        let userData = response.data.user || response.data;

        // Stocker tokens pour API
        setTokens(tokens.access, tokens.refresh);

        const storage = rememberMe ? localStorage : sessionStorage;
        storage.setItem("accessToken", tokens.access);
        storage.setItem("refreshToken", tokens.refresh);
        storage.setItem("user", JSON.stringify(userData));

        // Rafraîchir user
        try {
          const meResponse = await authAPI.me();
          userData = meResponse.data;
          storage.setItem("user", JSON.stringify(userData));
        } catch {
          console.warn("Could not fetch fresh user data");
        }

        setToken(tokens.access);
        setUser(userData);

        return userData;
      } catch (err) {
        const msg =
          err.response?.data?.detail ||
          err.response?.data?.error ||
          err.message ||
          "Login failed";
        setError(msg);
        throw new Error(msg);
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const register = useCallback(
    async (userData) => {
      setIsLoading(true);
      setError(null);
      try {
        const endpoint = '/auth/register/';
        const { ...registrationData } = userData;
        const response = await api.post(endpoint, registrationData);

        // Récupérer les tokens et user
        const { access, refresh, user } = response.data;

        // Stocker les tokens pour les requêtes futures
        setTokens(access, refresh);

        const storage = localStorage;
        storage.setItem("accessToken", access);
        storage.setItem("refreshToken", refresh);
        storage.setItem("user", JSON.stringify(user));

        setToken(access);
        setUser(user);

        toast.success("Inscription réussie ! Bienvenue 😄");

        return user;
      } catch (err) {
        const errorData = err.response?.data;
        let errorMessage = "Registration failed";

        if (errorData) {
          if (typeof errorData === "object") {
            errorMessage = Object.values(errorData).flat().join(", ");
          } else {
            errorMessage = errorData.toString();
          }
        }

        setError(errorMessage);
        throw new Error(errorMessage);
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  // Password reset
  const requestPasswordReset = async (email) => {
    try {
      await api.post("/auth/password/reset/", { email });
      return true;
    } catch (err) {
      throw new Error(
        err.response?.data?.error || "Impossible d'envoyer le mail"
      );
    }
  };

  const confirmPasswordReset = async (uid, token, newPassword) => {
    try {
      await api.post("/auth/password/reset/confirm/", {
        uid,
        token,
        new_password1: newPassword,
        new_password2: newPassword,
      });
      return true;
    } catch (err) {
      throw new Error(
        err.response?.data?.error || "Impossible de réinitialiser le mot de passe"
      );
    }
  };

  const logout = useCallback(async () => {
    setIsLoading(true);
    try {
      if (token) await authAPI.logout();
    } catch {
      console.warn("Logout API failed");
    } finally {
      handleLogout();
      setIsLoading(false);
      window.location.href = "/";
    }
  }, [token, handleLogout]);

  const contextValue = useMemo(
    () => ({
      user,
      token,
      login,
      logout,
      register,
      requestPasswordReset,
      confirmPasswordReset,
      isLoading,
      isAuthenticated: !!user && !!token,
      error,
    }),
    [user, token, login, logout, register, isLoading, error]
  );

  return (
    <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>
  );
};

// Custom hook to use the auth context
export const useAuth = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }

  return context;
};

