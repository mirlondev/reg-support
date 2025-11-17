// src/utils/userHelpers.ts
export const getUserType = (user: any): string => {
  if (!user) return "client";
  
  // Essayer toutes les variantes possibles du nom de champ
  return (
    user.userType ||
    user.user_type ||
    user.role ||
    user.userRole ||
    user.user_role ||
    user.type ||
    "client"
  );
};