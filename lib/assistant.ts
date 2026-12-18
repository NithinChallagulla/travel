export async function assistantReply({message,budget}:{message:string;budget?:number}) {
  return {type:"guidance",reply:"Use the journey search to select a bus city or flight airport and a travel date. Live fares and availability are returned by the configured supplier. Indian rail search requires approved IRCTC access."};
}
