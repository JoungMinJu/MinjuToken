
require("@nomicfoundation/hardhat-toolbox");
require('dotenv').config();
// .env 파일을 읽어서 환경변수로 만들어줌
// .config() 통해서 실제로 .env 파일 읽기 실행

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: { // solidity 컴파일러 설정 시작
    version: '0.8.20',
    settings: { // 컴파일러 세부 설정
      optimizer: { 
        enabled: true,
        runs: 200, // 최적화 강도 설정. 이 컨트랙트가 몇 번 실행될 것으로 예상하는가?
      },
    },
  },
  networks: { // 배포할 네트워크 정리
    giwaSepolia: { // 네트워크 이름 (내가 정함)
      url: process.env.GIWA_RPC_URL || 'https://sepolia-rpc.giwa.io',
      // 있으면 쓰고 없으면 기본값 사용
      chainId: 91342, // 블록체인 네트워크 식별 번호
      accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY]: [],
      // 있으면 배열에 넣어서 반환, 없으면 빈 배열
      // 여러 개의 계정을 사용할 수 있어서 배열을 쓴다
      gasPrice: 'auto',
    },

    // 로컬 테스트용. hardhat이 자동으로 만드는 로컬 블록체인
    hardhat: {
      chainId: 31337
    },
  },
  paths: { // 프로젝트 폴더 구조 정의
    sources: './contracts',
    tests: './test',
    cache: './cache',
    artifacts: './arfifacts',
  },
};

