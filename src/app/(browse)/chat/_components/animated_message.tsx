import { animated_component_props } from "@/types/chat";

export const AnimatedMessage = ({
  message,
  is_visible,
  avatar_url,
}: animated_component_props) => {
  return (
    <span className="">
      <div
        className={`
    flex items-start
    transition-all duration-200 ease-in-out
    ml-1 rounded-sm
    pt-1 text-sm
    pb-1
    ${is_visible ? "animate-fade-out-up" : ""}
  `}
      >
        {/* 1. 아바타 컨테이너: 크기 고정 (Shrink 방지) */}
        <span className="flex-shrink-0">
          <img
            className="w-6 h-6 object-cover bg-gray-400 rounded-full"
            src={avatar_url}
            alt="유저 아바타"
          />
        </span>

        <div className="flex-grow ml-1 pr-2 min-w-0">
          <span className="  break-all whitespace-normal">{message}</span>
        </div>
      </div>
    </span>
  );
};
