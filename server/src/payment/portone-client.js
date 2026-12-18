import axios from "axios";

const PORTONE_API_URL = "https://api.portone.io";

// paymentId로 결제 정보 조회 (PortOne V2)
// 404(결제창만 열고 닫아서 PortOne에 결제가 생성되지 않음)는 null, 그 외 오류는 throw
export const getPaymentInfoFromPortOne = async (paymentId) => {
  try {
    const { data } = await axios.get(
      `${PORTONE_API_URL}/payments/${encodeURIComponent(paymentId)}`,
      {
        headers: {
          Authorization: `PortOne ${process.env.PORTONE_SECRET_KEY}`,
        },
        timeout: 10000,
      },
    );
    return data;
  } catch (err) {
    if (err.response?.status === 404) return null;
    throw err;
  }
};
