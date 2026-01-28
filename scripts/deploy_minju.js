
const { ethers } = require('hardhat'); 

async function main() {
    console.log('Deploying MinjuToken to Giwa Sepolia...');

    const tokenName = 'MinjuToken';
    const tokenSymbol = 'MTO';
    const decimals = 18;
    const initialSupply = 1000000;

    const MinjuToken = await ethers.getContractFactory('MinjuToken');

    const token = await MinjuToken.deploy(
        tokenName,
        tokenSymbol,
        decimals,
        initialSupply
    );

    await token.waitForDeployment();
    const tokenAddress = await token.getAddress(); 

    console.log("MinjuToken deployed to :", tokenAddress);
    console.log("Token Name:", tokenName);
    console.log("Token Symbol:", tokenSymbol);
    console.log("Decimals: ", decimals);
    console.log("Initial Supply:", initialSupply);

    const [deployer] = await ethers.getSigners(); 

    console.log('Deployed by: ', deployer.address);

    console.log('Waiting for block confirmation...');
    await new Promise(resolve => setTimeout(resolve, 3000)); 
  
 try {
    const balance = await token.balanceOf(deployer.address);
    console.log('Deployer Balance:', ethers.formatUnits(balance, decimals));
  } catch (error) {
    console.log('Balance check skipped (contract still initializing)');
  }

    // .env 파일에 추가할 정보 출력
    console.log('\n Add this to your .env file:');
    console.log(`CONTRACT_ADDRESS=${tokenAddress}`);
}

main()
.then(() => process.exit(0)) // 성공하면 정상종료
.catch((error) => {
    console.error(error);
    process.exit(1);
}); // 에러면