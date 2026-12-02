"use client";
import { useViewerToken } from "@/hooks/useViewerToken";
import { useSearchParams } from "next/navigation";
import React, { useEffect, useRef, useState } from "react";
import { LiveKitRoom } from "@livekit/components-react";
import Video from "../_components/video";
import useUserStore from "@/store/user";
import ChatPage from "../../chat/chat-page";
import { useStreamingBarStore } from "@/store/bar-store";
import axios from "axios";
import { useLiveTimer } from "@/hooks/useLiveTimer";

const LivePage = ({ params }: { params: { id: string } }) => {
  const search_params = useSearchParams();
  const host_nickname = search_params.get("host_nickname");
  const host_email = search_params.get("host_email");
  const { user } = useUserStore((state) => state);
  const current_host_id = params.id;
  const current_host_nickname =
    host_nickname === null ? "유저없음" : host_nickname;
  const current_host_email = host_email === null ? "유저없음" : host_email;
  // const { data: get_user_info_about_live } = useQuery({
  //   queryKey: ["get_user_info_about_live"],
  //   queryFn: () => getUserInfoAboutLive(current_host_id),
  // });

  const [show_streamer_info_bar, set_show_streamer_info_bar] = useState(false);

  // const live_information = get_user_info_about_live?.live_information[0];
  const [room_name, set_room_name] = useState("");
  //유저일 때와  , 비로그인 유저일대를
  const { token, name, identity } = useViewerToken(current_host_id);
  const icon = useStreamingBarStore((state) => state.icon);
  const [streaming_timer, set_streaming_timer] = useState<string | null>(null);
  const [is_info_active, set_is_info_active] = useState(false);
  const timerRef = useRef<HTMLSpanElement | null>(null);

  const { live_time } = useLiveTimer({ streaming_timer });
  useEffect(() => {
    const URL = process.env.NEXT_PUBLIC_LIVE_POST_API!; // 프로토콜 추가
    const getStreamingStartAt = async () => {
      try {
        const res = await axios.post(URL, { id: "Alicia Doe" });
        const data = res.data;
        set_streaming_timer(data.time);
      } catch (error) {
        console.error("API 호출 중 오류 발생:", error);
      }
    };

    getStreamingStartAt();
  }, []);
  useEffect(() => {
    const info_active_check = icon.includes("streamer");
    if (info_active_check) {
      set_is_info_active(false);
    } else {
      set_is_info_active(true);
    }
  }, [icon]);
  useEffect(() => {
    if (current_host_id) {
      set_room_name(current_host_id);
    }
  }, []);

  if (!token || !name || !identity) {
    // return <div>Cannot watch the stream</div>;
  }
  const videoRef = useRef<HTMLDivElement>(null);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const handleFullScreen = () => {
    if (!isFullScreen) {
      // 전체 화면 진입
      if (videoRef?.current?.requestFullscreen) {
        videoRef?.current.requestFullscreen();
      }
    } else {
      // 전체 화면 종료
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    }
    setIsFullScreen(!isFullScreen);
  };

  const liquidEase = {
    transitionTimingFunction: "cubic-bezier(0.25, 0.1, 0.25, 1)",
  };
  return (
    <div>
      <div className="grid grid-cols-12 h-[75vh] relative ">
        <div
          ref={videoRef}
          className="col-start-2 col-span-7 h-full"
          onMouseOver={() => {
            set_show_streamer_info_bar(true);
          }}
          onMouseLeave={() => set_show_streamer_info_bar(false)}
        >
          <LiveKitRoom
            // 시청자는 송출하지 않는다 (예전에는 audio={true}라서 시청자에게 마이크 권한을 요청했다)
            audio={false}
            video={false}
            token={token}
            serverUrl={process.env.NEXT_PUBLIC_LIVEKIT_WS_URL}
            className="h-full w-full "
            // @ts-ignore
            adaptiveStream={true}
            dynacast={true}
            // @ts-ignore
          >
            <Video
              host_name={current_host_nickname}
              host_identity={current_host_id}
            />
          </LiveKitRoom>
        </div>
        <div
          className={`col-start-9 col-span-3
           overflow-hidden relative
           h-full ml-4 rounded-xl border border-black
          `}
        >
          <div className="absolute inset-0 z-10">
            <ChatPage
              current_host_nickname={current_host_nickname}
              current_host_id={current_host_id}
            />
          </div>
        </div>
      </div>

      {/* <div>
        방송 경과 시간: <span ref={timerRef}>{live_time}</span>
        <StreamerInfo
          live_information={live_information}
          current_host_id={current_host_id}
          current_host_email={current_host_nickname}
        />
        새로운 공간
      </div> */}
    </div>
  );
};

export default LivePage;
