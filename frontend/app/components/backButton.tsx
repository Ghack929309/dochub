import { Icon } from "~/components/Icon";
import { useNavigate } from "react-router";

export const BackButton = () => {
  const navigate = useNavigate();
  return (
    <button
      onClick={() => navigate(-1)}
      className="w-9 h-9 rounded-xl bg-surface flex items-center justify-center shrink-0 lg:hidden"
    >
      <Icon name="arrow-left" size={18} color="#F1F5F9" />
    </button>
  );
};
