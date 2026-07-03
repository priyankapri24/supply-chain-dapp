// console.log("SCRIPT LOADED");

// const web3 = new Web3(window.ethereum);
// var account;

// const CONTRACT_ADDR = "0x7658229156AE907af326848184a71aFA9F045E01";
// const CONTRACT_ABI = [
// 	{
// 		"inputs": [
// 			{
// 				"internalType": "string[]",
// 				"name": "_candidateName",
// 				"type": "string[]"
// 			}
// 		],
// 		"stateMutability": "nonpayable",
// 		"type": "constructor"
// 	},
// 	{
// 		"inputs": [
// 			{
// 				"internalType": "uint256",
// 				"name": "_candidateId",
// 				"type": "uint256"
// 			}
// 		],
// 		"name": "vote",
// 		"outputs": [],
// 		"stateMutability": "nonpayable",
// 		"type": "function"
// 	},
// 	{
// 		"inputs": [],
// 		"name": "candidateCount",
// 		"outputs": [
// 			{
// 				"internalType": "uint256",
// 				"name": "",
// 				"type": "uint256"
// 			}
// 		],
// 		"stateMutability": "view",
// 		"type": "function"
// 	},
// 	{
// 		"inputs": [
// 			{
// 				"internalType": "uint256",
// 				"name": "",
// 				"type": "uint256"
// 			}
// 		],
// 		"name": "candidates",
// 		"outputs": [
// 			{
// 				"internalType": "uint256",
// 				"name": "id",
// 				"type": "uint256"
// 			},
// 			{
// 				"internalType": "string",
// 				"name": "name",
// 				"type": "string"
// 			},
// 			{
// 				"internalType": "uint256",
// 				"name": "voteCount",
// 				"type": "uint256"
// 			}
// 		],
// 		"stateMutability": "view",
// 		"type": "function"
// 	},
// 	{
// 		"inputs": [
// 			{
// 				"internalType": "uint256",
// 				"name": "_candidateId",
// 				"type": "uint256"
// 			}
// 		],
// 		"name": "getVoteCount",
// 		"outputs": [
// 			{
// 				"internalType": "uint256",
// 				"name": "",
// 				"type": "uint256"
// 			}
// 		],
// 		"stateMutability": "view",
// 		"type": "function"
// 	},
// 	{
// 		"inputs": [
// 			{
// 				"internalType": "address",
// 				"name": "",
// 				"type": "address"
// 			}
// 		],
// 		"name": "hasVoted",
// 		"outputs": [
// 			{
// 				"internalType": "bool",
// 				"name": "",
// 				"type": "bool"
// 			}
// 		],
// 		"stateMutability": "view",
// 		"type": "function"
// 	}
// ]

// const contract = new web3.eth.Contract(CONTRACT_ABI, CONTRACT_ADDR);
// document.addEventListener("DOMContentLoaded", async function () {

// 	if (window.ethereum) {

// 		const accounts = await ethereum.request({
// 			method: "eth_requestAccounts"
// 		});

// 		account = accounts[0];

// 		console.log(account);

// 	} else {

// 		alert("MetaMask is not installed");

// 	}

// 	contract.methods.candidateCount().call().then((e) => {
// 		for (var i = 1; i <= e; i++) {

// 			contract.methods.candidates(i).call().then((f) => {

// 				document.getElementById(f.id).innerHTML = f.name;
// 				document.getElementById("candidate" + f.id).innerHTML = f.voteCount;

// 			});
// 		}
// 	})


// });


    console.log("SCRIPT LOADED");
 
    const web3 = new Web3(window.ethereum);
    var account;
 
    const CONTRACT_ADDR = "0x7658229156AE907af326848184a71aFA9F045E01";
    const CONTRACT_ABI = [
      {
        "inputs": [{"internalType": "string[]","name": "_candidateName","type": "string[]"}],
        "stateMutability": "nonpayable","type": "constructor"
      },
      {
        "inputs": [{"internalType": "uint256","name": "_candidateId","type": "uint256"}],
        "name": "vote","outputs": [],"stateMutability": "nonpayable","type": "function"
      },
      {
        "inputs": [],"name": "candidateCount",
        "outputs": [{"internalType": "uint256","name": "","type": "uint256"}],
        "stateMutability": "view","type": "function"
      },
      {
        "inputs": [{"internalType": "uint256","name": "","type": "uint256"}],
        "name": "candidates",
        "outputs": [
          {"internalType": "uint256","name": "id","type": "uint256"},
          {"internalType": "string","name": "name","type": "string"},
          {"internalType": "uint256","name": "voteCount","type": "uint256"}
        ],
        "stateMutability": "view","type": "function"
      },
      {
        "inputs": [{"internalType": "uint256","name": "_candidateId","type": "uint256"}],
        "name": "getVoteCount",
        "outputs": [{"internalType": "uint256","name": "","type": "uint256"}],
        "stateMutability": "view","type": "function"
      },
      {
        "inputs": [{"internalType": "address","name": "","type": "address"}],
        "name": "hasVoted",
        "outputs": [{"internalType": "bool","name": "","type": "bool"}],
        "stateMutability": "view","type": "function"
      }
    ];
 
    const contract = new web3.eth.Contract(CONTRACT_ABI, CONTRACT_ADDR);
 
    document.addEventListener("DOMContentLoaded", async function () {
      if (window.ethereum) {
        const accounts = await ethereum.request({ method: "eth_requestAccounts" });
        account = accounts[0];
        console.log(account);
        if (typeof updateWalletUI === 'function') updateWalletUI(account);
      } else {
        alert("MetaMask is not installed");
      }
 
      contract.methods.candidateCount().call().then((e) => {
        document.getElementById('candidateCountStat').textContent = e;
        for (var i = 1; i <= e; i++) {
          contract.methods.candidates(i).call().then((f) => {
            document.getElementById(f.id).innerHTML = f.name;
            document.getElementById("candidate" + f.id).innerHTML = f.voteCount;
            if (typeof updateBars === 'function') updateBars();
          });
        }
      });
    });
 
    function vote() {
      var candidateId = document.getElementById("candidate").value;
      contract.methods.vote(candidateId).send({ from: account })
        .then(() => {
          if (typeof showToast === 'function') showToast('Vote submitted successfully!', 'success');
          document.getElementById("candidate").value = "";
        })
        .catch((err) => {
          if (typeof showToast === 'function') showToast('Transaction failed or already voted.', 'error');
          console.error(err);
        });
    }
