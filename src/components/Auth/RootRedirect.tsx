// RootRedirect.tsx
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { getUserType } from "../../utils/userHelpers";

const RootRedirect: React.FC = () => {
  const { user, isLoading } = useAuth();
  const navigate = useNavigate();
  const [hasRedirected, setHasRedirected] = useState(false);

  useEffect(() => {
    // Éviter les redirections multiples
    if (hasRedirected) return;
    
    // Attendre que le chargement soit terminé
    if (isLoading) return;

    // Utilisateur non connecté
    if (!user) {
      setHasRedirected(true);
      navigate("/home", { replace: true });
      return;
    }

    // Obtenir le type d'utilisateur de manière robuste
    const userType = getUserType(user);

    // Rediriger selon le type
    let targetPath = "/home";
    
    if (userType === "admin") {
      targetPath = "/admin/dashboard";
    } else if (userType === "technician") {
      targetPath = "/technician/dashboard";
    } else if (userType === "client") {
      targetPath = "/client/dashboard";
    }

    setHasRedirected(true);
    navigate(targetPath, { replace: true });
  }, [user, isLoading, navigate, hasRedirected]);

  // Afficher un loader pendant la redirection
  return (
    <div style={{ 
      display: 'flex', 
      justifyContent: 'center', 
      alignItems: 'center', 
      height: '100vh' 
    }}>
      <div>Chargement...</div>
    </div>
  );
};

export default RootRedirect;